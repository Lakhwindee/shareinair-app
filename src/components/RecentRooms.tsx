import React from 'react';
import { Clock, Folder, ArrowUpRight, HardDrive, Radio } from 'lucide-react';
import { RecentRoom } from '../types';
import { formatRelativeTime } from '../utils/fileUtils';

interface RecentRoomsProps {
  recentRooms: RecentRoom[];
  onSelectRoom: (code: string) => void;
  onRemoveRoom: (code: string) => void;
}

export const RecentRooms: React.FC<RecentRoomsProps> = ({
  recentRooms,
  onSelectRoom,
  onRemoveRoom,
}) => {
  if (recentRooms.length === 0) {
    return (
      <div id="recent-rooms-empty" className="mt-8 text-center">
        <p className="text-xs text-slate-500 flex items-center justify-center gap-1.5">
          <Clock className="w-3.5 h-3.5" />
          <span>Recently created or visited rooms will appear here for 1-click access.</span>
        </p>
      </div>
    );
  }

  return (
    <div id="recent-rooms-section" className="mt-10 max-w-2xl w-full mx-auto px-4">
      <div className="flex items-center justify-between mb-3.5">
        <h3 className="text-xs uppercase font-bold tracking-wider text-slate-400 flex items-center gap-2">
          <Clock className="w-3.5 h-3.5 text-cyan-400" />
          <span>Recent Shared Rooms</span>
        </h3>
        <span className="text-[11px] text-slate-500">{recentRooms.length} saved</span>
      </div>

      <div
        id="recent-rooms-grid"
        className="grid grid-cols-1 sm:grid-cols-2 gap-3"
      >
        {recentRooms.map((room) => (
          <div
            key={room.code}
            id={`recent-room-${room.code}`}
            onClick={() => onSelectRoom(room.code)}
            className="group relative flex items-center justify-between p-3.5 bg-slate-900/80 hover:bg-slate-800/90 border border-slate-800 hover:border-cyan-500/50 rounded-2xl transition-all cursor-pointer shadow-md hover:shadow-cyan-950/20"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 bg-slate-950 rounded-xl border border-slate-800 text-cyan-400 shrink-0 group-hover:border-cyan-500/40 transition-colors">
                <Folder className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold text-white tracking-widest group-hover:text-cyan-300 transition-colors">
                    {room.code}
                  </span>
                  {room.isPaused ? (
                    <span className="text-[9px] uppercase px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      Paused
                    </span>
                  ) : (
                    <span className="flex h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  )}
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                  <span>{room.fileCount} file{room.fileCount !== 1 ? 's' : ''}</span>
                  <span>&bull;</span>
                  <span>{formatRelativeTime(room.lastVisited)}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <div className="p-1.5 text-slate-400 group-hover:text-cyan-400 transition-colors">
                <ArrowUpRight className="w-4 h-4" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
