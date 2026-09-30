import { doc, setDoc, onSnapshot, arrayUnion } from 'firebase/firestore';
import { db } from './firebase';

export type P2PStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface P2PFileTransferCallbacks {
  onStatusChange?: (status: P2PStatus) => void;
  onFileTransferProgress?: (fileId: string, percent: number, bytesTransferred: number) => void;
  onFileReceived?: (fileId: string, blob: Blob) => void;
  onFileRequested?: (fileId: string) => Promise<File | Blob | null | undefined> | File | Blob | null | undefined;
  onError?: (err: any) => void;
}

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
  ],
};

const CHUNK_SIZE = 64 * 1024; // 64KB WebRTC optimal throughput data chunks (prevents packet fragmentation)

export class P2PTransferManager {
  private pc: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private roomCode: string = '';
  private role: 'sender' | 'receiver' = 'receiver';
  private callbacks: P2PFileTransferCallbacks = {};
  private status: P2PStatus = 'disconnected';
  private pollInterval: any = null;
  private unsubscribeFirestoreSignal: (() => void) | null = null;
  private isDestroyed: boolean = false;
  private seenCandidates = new Set<string>();

  // Receiving state
  private activeIncomingFileId: string | null = null;
  private incomingChunks: ArrayBuffer[] = [];
  private incomingTotalChunks: number = 0;
  private incomingMimeType: string = 'application/octet-stream';
  private incomingFileSize: number = 0;
  private receivedBytes: number = 0;

  constructor(callbacks?: P2PFileTransferCallbacks) {
    if (callbacks) {
      this.callbacks = callbacks;
    }
  }

  public setCallbacks(callbacks: P2PFileTransferCallbacks) {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  public getStatus(): P2PStatus {
    return this.status;
  }

  private updateStatus(newStatus: P2PStatus) {
    if (this.status !== newStatus) {
      this.status = newStatus;
      this.callbacks.onStatusChange?.(newStatus);
    }
  }

  private async postSignal(data: any) {
    if (!this.roomCode || this.isDestroyed) return;
    try {
      // 1. Post to Firestore signal doc so it works instantly on static deployments
      const signalRef = doc(db, 'rooms', this.roomCode, 'signals', 'webrtc');
      await setDoc(signalRef, data, { merge: true });
    } catch {}
    try {
      // 2. Also post to backend if available
      await fetch(`/api/rooms/${this.roomCode}/signal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
    } catch {}
  }

  public async handleIncomingSignal(data: any) {
    if (this.isDestroyed || !this.pc || !data) return;
    try {
      if (this.role === 'sender') {
        if (data.answer && this.pc.signalingState === 'have-local-offer') {
          await this.pc.setRemoteDescription(new RTCSessionDescription(data.answer));
        }
        const candidates = Array.isArray(data.receiverCandidates)
          ? data.receiverCandidates
          : data.receiverCandidate
          ? [data.receiverCandidate]
          : [];
        if (candidates.length > 0 && this.pc.remoteDescription) {
          for (const cand of candidates) {
            const key = JSON.stringify(cand);
            if (!this.seenCandidates.has(key)) {
              this.seenCandidates.add(key);
              try {
                await this.pc.addIceCandidate(new RTCIceCandidate(cand));
              } catch {}
            }
          }
        }
      } else {
        if (data.offer && (this.pc.signalingState === 'stable' || this.pc.signalingState === 'have-local-offer')) {
          await this.pc.setRemoteDescription(new RTCSessionDescription(data.offer));
          const answer = await this.pc.createAnswer();
          await this.pc.setLocalDescription(answer);
          await this.postSignal({
            answer: { type: answer.type, sdp: answer.sdp },
          });
        }
        const candidates = Array.isArray(data.senderCandidates)
          ? data.senderCandidates
          : data.senderCandidate
          ? [data.senderCandidate]
          : [];
        if (candidates.length > 0 && this.pc.remoteDescription) {
          for (const cand of candidates) {
            const key = JSON.stringify(cand);
            if (!this.seenCandidates.has(key)) {
              this.seenCandidates.add(key);
              try {
                await this.pc.addIceCandidate(new RTCIceCandidate(cand));
              } catch {}
            }
          }
        }
      }
    } catch (e) {
      console.warn('Error handling incoming WebRTC signal:', e);
    }
  }

  public async init(roomCode: string, role: 'sender' | 'receiver') {
    this.cleanup();
    this.roomCode = roomCode.trim().toUpperCase();
    this.role = role;
    this.isDestroyed = false;
    this.seenCandidates.clear();
    this.updateStatus('connecting');

    try {
      this.pc = new RTCPeerConnection(ICE_SERVERS);

      this.pc.oniceconnectionstatechange = () => {
        if (!this.pc) return;
        if (this.pc.iceConnectionState === 'connected' || this.pc.iceConnectionState === 'completed') {
          this.updateStatus('connected');
        } else if (this.pc.iceConnectionState === 'failed' || this.pc.iceConnectionState === 'disconnected') {
          this.updateStatus('disconnected');
        }
      };

      if (this.role === 'sender') {
        // Sender creates data channel
        this.dataChannel = this.pc.createDataChannel('fileTransfer', {
          ordered: true,
        });
        this.setupDataChannel(this.dataChannel);

        this.pc.onicecandidate = (event) => {
          if (event.candidate && !this.isDestroyed) {
            const cand = event.candidate.toJSON();
            this.postSignal({
              senderCandidate: cand,
              senderCandidates: arrayUnion(cand),
            });
          }
        };

        // Create and post offer
        const offer = await this.pc.createOffer();
        await this.pc.setLocalDescription(offer);

        await this.postSignal({
          offer: { type: offer.type, sdp: offer.sdp },
        });

        // Real-time Firestore signal listener (zero latency for static deployments)
        try {
          const signalRef = doc(db, 'rooms', this.roomCode, 'signals', 'webrtc');
          this.unsubscribeFirestoreSignal = onSnapshot(
            signalRef,
            (snap) => {
              if (snap.exists() && !this.isDestroyed) {
                this.handleIncomingSignal(snap.data());
              }
            },
            (err) => {
              console.warn('P2P Firestore offer signal error:', err?.message || err);
            }
          );
        } catch {}

        // Fast poll fallback for receiver's answer and candidates
        this.pollInterval = setInterval(async () => {
          if (this.isDestroyed || !this.pc) return;
          try {
            const res = await fetch(`/api/rooms/${this.roomCode}/signal`);
            if (!res.ok) return;
            const data = await res.json();
            this.handleIncomingSignal(data);
          } catch {}
        }, 1000);
      } else {
        // Receiver handles incoming data channel
        this.pc.ondatachannel = (event) => {
          this.dataChannel = event.channel;
          this.setupDataChannel(this.dataChannel);
        };

        this.pc.onicecandidate = (event) => {
          if (event.candidate && !this.isDestroyed) {
            const cand = event.candidate.toJSON();
            this.postSignal({
              receiverCandidate: cand,
              receiverCandidates: arrayUnion(cand),
            });
          }
        };

        // Real-time Firestore signal listener (zero latency for static deployments)
        try {
          const signalRef = doc(db, 'rooms', this.roomCode, 'signals', 'webrtc');
          this.unsubscribeFirestoreSignal = onSnapshot(
            signalRef,
            (snap) => {
              if (snap.exists() && !this.isDestroyed) {
                this.handleIncomingSignal(snap.data());
              }
            },
            (err) => {
              console.warn('P2P Firestore receiver signal error:', err?.message || err);
            }
          );
        } catch {}

        // Fast poll fallback for sender's offer and candidates
        this.pollInterval = setInterval(async () => {
          if (this.isDestroyed || !this.pc) return;
          try {
            const res = await fetch(`/api/rooms/${this.roomCode}/signal`);
            if (!res.ok) return;
            const data = await res.json();
            this.handleIncomingSignal(data);
          } catch {}
        }, 1000);
      }
    } catch (err) {
      console.warn('P2P initialization error:', err);
      this.updateStatus('error');
      this.callbacks.onError?.(err);
    }
  }

  private setupDataChannel(channel: RTCDataChannel) {
    channel.binaryType = 'arraybuffer';

    channel.onopen = () => {
      this.updateStatus('connected');
    };

    channel.onclose = () => {
      this.updateStatus('disconnected');
    };

    channel.onerror = (err) => {
      console.warn('DataChannel error:', err);
      this.callbacks.onError?.(err);
    };

    channel.onmessage = async (event) => {
      if (typeof event.data === 'string') {
        try {
          const meta = JSON.parse(event.data);
          if (meta.type === 'REQUEST_FILE' && meta.fileId) {
            if (this.callbacks.onFileRequested) {
              const requestedFile = await this.callbacks.onFileRequested(meta.fileId);
              if (requestedFile) {
                this.sendFile(meta.fileId, requestedFile);
              }
            }
          } else if (meta.type === 'START_FILE') {
            this.activeIncomingFileId = meta.fileId;
            this.incomingMimeType = meta.mimeType || 'application/octet-stream';
            this.incomingFileSize = meta.size;
            this.incomingTotalChunks = meta.totalChunks;
            this.incomingChunks = [];
            this.receivedBytes = 0;
            this.callbacks.onFileTransferProgress?.(meta.fileId, 0, 0);
          } else if (meta.type === 'END_FILE') {
            if (this.activeIncomingFileId === meta.fileId) {
              const blob = new Blob(this.incomingChunks, { type: this.incomingMimeType });
              this.callbacks.onFileTransferProgress?.(meta.fileId, 100, this.incomingFileSize);
              this.callbacks.onFileReceived?.(meta.fileId, blob);
              this.incomingChunks = [];
              this.activeIncomingFileId = null;
            }
          }
        } catch {}
      } else if (event.data instanceof ArrayBuffer) {
        if (this.activeIncomingFileId) {
          this.incomingChunks.push(event.data);
          this.receivedBytes += event.data.byteLength;
          const pct = Math.min(100, Math.round((this.receivedBytes / (this.incomingFileSize || 1)) * 100));
          this.callbacks.onFileTransferProgress?.(this.activeIncomingFileId, pct, this.receivedBytes);
        }
      }
    };
  }

  public requestFile(fileId: string): boolean {
    if (!this.dataChannel || this.dataChannel.readyState !== 'open') {
      return false;
    }
    try {
      this.dataChannel.send(JSON.stringify({ type: 'REQUEST_FILE', fileId }));
      return true;
    } catch {
      return false;
    }
  }

  public async sendFile(
    fileId: string,
    file: File | Blob,
    onProgress?: (percent: number) => void
  ): Promise<boolean> {
    if (!this.dataChannel || this.dataChannel.readyState !== 'open') {
      return false;
    }

    try {
      const fileSize = file.size;
      const totalChunks = Math.ceil(fileSize / CHUNK_SIZE);

      // Configure low threshold for fast non-blocking streaming
      this.dataChannel.bufferedAmountLowThreshold = 2 * 1024 * 1024; // 2MB

      // 1. Send Header
      this.dataChannel.send(
        JSON.stringify({
          type: 'START_FILE',
          fileId,
          size: fileSize,
          mimeType: file.type || 'application/octet-stream',
          totalChunks,
        })
      );

      // 2. Stream Binary Chunks on-the-fly with zero-RAM stream slicing
      for (let i = 0; i < totalChunks; i++) {
        const start = i * CHUNK_SIZE;
        const end = Math.min(fileSize, start + CHUNK_SIZE);
        const chunkBlob = file.slice(start, end);
        const chunk = await chunkBlob.arrayBuffer();

        // Manage buffer backpressure without heavy sleep delays
        if (this.dataChannel.bufferedAmount > 4 * 1024 * 1024) {
          await new Promise<void>((resolve) => {
            const channel = this.dataChannel;
            if (!channel) return resolve();
            let resolved = false;
            const onLow = () => {
              if (!resolved) {
                resolved = true;
                channel.removeEventListener('bufferedamountlow', onLow);
                resolve();
              }
            };
            channel.addEventListener('bufferedamountlow', onLow);
            setTimeout(() => {
              if (!resolved) {
                resolved = true;
                channel.removeEventListener('bufferedamountlow', onLow);
                resolve();
              }
            }, 10);
          });
        }

        this.dataChannel.send(chunk);
        const pct = Math.round(((i + 1) / totalChunks) * 100);
        onProgress?.(pct);
        this.callbacks.onFileTransferProgress?.(fileId, pct, end);
      }

      // 3. Send Completion
      this.dataChannel.send(
        JSON.stringify({
          type: 'END_FILE',
          fileId,
        })
      );

      return true;
    } catch (e) {
      console.warn('Failed to send file via P2P:', e);
      return false;
    }
  }

  public cleanup() {
    this.isDestroyed = true;
    if (this.unsubscribeFirestoreSignal) {
      try {
        this.unsubscribeFirestoreSignal();
      } catch {}
      this.unsubscribeFirestoreSignal = null;
    }
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    if (this.dataChannel) {
      try {
        this.dataChannel.close();
      } catch {}
      this.dataChannel = null;
    }
    if (this.pc) {
      try {
        this.pc.close();
      } catch {}
      this.pc = null;
    }
    this.updateStatus('disconnected');
    this.incomingChunks = [];
    this.activeIncomingFileId = null;
    this.seenCandidates.clear();
  }
}
