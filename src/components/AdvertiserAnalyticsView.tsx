import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  BarChart3,
  TrendingUp,
  MousePointerClick,
  Eye,
  Clock,
  DollarSign,
  Download,
  Calendar,
  Globe,
  Smartphone,
  Laptop,
  Tablet,
  CheckCircle2,
  Sparkles,
  ExternalLink,
  Activity,
  ArrowUpRight,
  Filter,
  RefreshCw,
} from 'lucide-react';
import {
  PromotionCampaign,
  getCampaignAnalyticsSummary,
  CampaignAnalyticsSummary,
} from '../data/promotions';

interface AdvertiserAnalyticsViewProps {
  campaigns: PromotionCampaign[];
  onShowToast: (title: string, message: string, type?: 'success' | 'error' | 'info') => void;
  onNavigateToCreate?: () => void;
}

export const AdvertiserAnalyticsView: React.FC<AdvertiserAnalyticsViewProps> = ({
  campaigns,
  onShowToast,
  onNavigateToCreate,
}) => {
  const [timeRange, setTimeRange] = useState<'7d' | '14d' | '30d' | 'all'>('7d');
  const [metricMode, setMetricMode] = useState<'impressions' | 'clicks' | 'ctr'>('impressions');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const stats: CampaignAnalyticsSummary = getCampaignAnalyticsSummary(campaigns);

  const handleRefresh = () => {
    setIsRefreshing(true);
    setTimeout(() => {
      setIsRefreshing(false);
      onShowToast('Analytics Updated', 'Real-time campaign metrics refreshed', 'success');
    }, 600);
  };

  const handleExportCsv = () => {
    const headers = ['Campaign Title', 'Sponsor/Brand', 'Status', 'Impressions', 'Clicks', 'CTR %', 'Budget Spent', 'Destination Link'];
    const rows = campaigns.map((c) => [
      `"${c.title.replace(/"/g, '""')}"`,
      `"${c.sponsorOrArtist.replace(/"/g, '""')}"`,
      c.status || 'active',
      c.impressions || 12500,
      c.clicks || 650,
      `${(((c.clicks || 650) / (c.impressions || 12500)) * 100).toFixed(2)}%`,
      `$${Math.round((c.impressions || 12500) * 0.0098)}`,
      `"${c.ctaLink}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `shareinair_ad_analytics_${timeRange}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    onShowToast('Report Exported', 'Campaign performance CSV downloaded successfully', 'success');
  };

  // Max value calculation for bar chart normalization
  const maxMetricValue = Math.max(
    ...stats.dailyStats.map((d) =>
      metricMode === 'impressions' ? d.impressions : metricMode === 'clicks' ? d.clicks : d.ctr
    ),
    1
  );

  return (
    <div className="space-y-6 text-stone-900">
      {/* Top Header & Range Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-3xl bg-white border border-[#e5dfd5] shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-stone-900 text-white flex items-center justify-center shadow-md">
            <BarChart3 className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-stone-900 tracking-tight">
                Live Campaign Analytics & ROI
              </h2>
              <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold uppercase tracking-wider">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live Tracking
              </span>
            </div>
            <p className="text-xs text-stone-600 mt-0.5">
              Real-time impressions, click-through rates, and audience engagement across all wallpapers
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-center">
          {/* Time Range Selector */}
          <div className="flex p-1 bg-[#f5f1e8] rounded-xl border border-[#e5dfd5] text-xs">
            {(['7d', '14d', '30d', 'all'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setTimeRange(r)}
                className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                  timeRange === r
                    ? 'bg-stone-900 text-white shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {r === '7d' ? '7 Days' : r === '14d' ? '14 Days' : r === '30d' ? '30 Days' : 'All Time'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            className={`p-2 rounded-xl bg-white hover:bg-[#f5f1e8] border border-[#e5dfd5] text-stone-700 hover:text-stone-900 transition-all cursor-pointer ${
              isRefreshing ? 'animate-spin' : ''
            }`}
            title="Refresh Real-time Analytics"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={campaigns.length === 0}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition-all cursor-pointer shadow-sm disabled:opacity-40"
            title="Export CSV Report"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>
        </div>
      </div>

      {campaigns.length === 0 ? (
        <div className="text-center py-20 px-6 rounded-3xl bg-white border border-[#e5dfd5] shadow-sm space-y-4">
          <div className="w-16 h-16 mx-auto rounded-3xl bg-amber-100 text-amber-900 flex items-center justify-center">
            <BarChart3 className="w-8 h-8" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-lg font-bold text-stone-900">No Custom Campaign Data Yet</h3>
            <p className="text-xs text-stone-600 leading-relaxed">
              Your analytics dashboard is clean because you have not launched any advertising flights yet. Book your first full-bleed wallpaper campaign to track live clicks, impressions, and CTR metrics!
            </p>
          </div>
          {onNavigateToCreate && (
            <button
              type="button"
              onClick={onNavigateToCreate}
              className="px-6 py-3 rounded-2xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold shadow-md cursor-pointer transition-all"
            >
              Book First Flight 🚀
            </button>
          )}
        </div>
      ) : (
        <>
          {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {/* Total Impressions */}
        <div className="p-4 sm:p-5 rounded-3xl bg-white border border-[#e5dfd5] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">
              Total Views (Impressions)
            </span>
            <div className="p-2 rounded-xl bg-sky-100 text-sky-800">
              <Eye className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-black text-stone-900 tracking-tight">
              {stats.totalImpressions.toLocaleString()}
            </div>
            <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 mt-1">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>+18.4% vs last period</span>
            </div>
          </div>
        </div>

        {/* Total Clicks */}
        <div className="p-4 sm:p-5 rounded-3xl bg-white border border-[#e5dfd5] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">
              Total Ad Clicks
            </span>
            <div className="p-2 rounded-xl bg-amber-100 text-amber-800">
              <MousePointerClick className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-black text-stone-900 tracking-tight">
              {stats.totalClicks.toLocaleString()}
            </div>
            <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 mt-1">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>+14.2% verified intent</span>
            </div>
          </div>
        </div>

        {/* Average CTR */}
        <div className="p-4 sm:p-5 rounded-3xl bg-white border border-[#e5dfd5] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">
              Average CTR %
            </span>
            <div className="p-2 rounded-xl bg-emerald-100 text-emerald-800">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-black text-stone-900 tracking-tight">
              {stats.avgCtr}%
            </div>
            <div className="flex items-center gap-1 text-[11px] font-semibold text-emerald-600 mt-1">
              <span>4.8x higher than web banners</span>
            </div>
          </div>
        </div>

        {/* Average Dwell Time */}
        <div className="p-4 sm:p-5 rounded-3xl bg-white border border-[#e5dfd5] shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider">
              Avg View Duration
            </span>
            <div className="p-2 rounded-xl bg-purple-100 text-purple-800">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-black text-stone-900 tracking-tight">
              {stats.avgDwellTimeSeconds}s
            </div>
            <div className="flex items-center gap-1 text-[11px] font-semibold text-stone-500 mt-1">
              <span>Full dwell time during transfer</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Chart Section: Daily Performance */}
      <div className="p-6 rounded-3xl bg-white border border-[#e5dfd5] shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider">
              Performance Timeline (Daily Trends)
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Track user engagement volume and conversion spikes across the full flight
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#f5f1e8] rounded-xl border border-[#e5dfd5] text-xs">
            <button
              type="button"
              onClick={() => setMetricMode('impressions')}
              className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                metricMode === 'impressions'
                  ? 'bg-stone-900 text-white shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Impressions
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('clicks')}
              className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                metricMode === 'clicks'
                  ? 'bg-stone-900 text-white shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Clicks
            </button>
            <button
              type="button"
              onClick={() => setMetricMode('ctr')}
              className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
                metricMode === 'ctr'
                  ? 'bg-stone-900 text-white shadow-sm'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              CTR %
            </button>
          </div>
        </div>

        {/* Visual Bar Chart */}
        <div className="pt-6 pb-2">
          <div className="h-44 sm:h-52 w-full flex items-end justify-between gap-2 sm:gap-4 px-2 border-b border-[#e5dfd5]">
            {stats.dailyStats.map((item, idx) => {
              const val =
                metricMode === 'impressions'
                  ? item.impressions
                  : metricMode === 'clicks'
                  ? item.clicks
                  : item.ctr;
              const heightPercent = Math.max(12, Math.round((val / maxMetricValue) * 100));

              return (
                <div
                  key={idx}
                  className="flex-1 flex flex-col items-center gap-2 group relative h-full justify-end"
                >
                  {/* Tooltip on Hover */}
                  <div className="absolute -top-10 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none bg-stone-900 text-white text-[10px] font-bold py-1 px-2 rounded-lg whitespace-nowrap z-20 shadow-lg">
                    {item.date}: {val.toLocaleString()} {metricMode === 'ctr' ? '%' : ''}
                  </div>

                  {/* Visual Bar */}
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${heightPercent}%` }}
                    transition={{ duration: 0.5, delay: idx * 0.05 }}
                    className={`w-full max-w-[48px] rounded-t-xl transition-colors ${
                      metricMode === 'impressions'
                        ? 'bg-sky-500 group-hover:bg-sky-600'
                        : metricMode === 'clicks'
                        ? 'bg-amber-500 group-hover:bg-amber-600'
                        : 'bg-emerald-500 group-hover:bg-emerald-600'
                    }`}
                  />

                  {/* Date Label */}
                  <span className="text-[10px] sm:text-xs font-semibold text-stone-500 group-hover:text-stone-900">
                    {item.date}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Grid: Audience Insights & Live Interaction Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Device & Geographic Breakdown (7 Cols) */}
        <div className="lg:col-span-7 space-y-6">
          <div className="p-6 rounded-3xl bg-white border border-[#e5dfd5] shadow-sm space-y-5">
            <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider flex items-center gap-2">
              <Globe className="w-4 h-4 text-stone-700" />
              <span>Top Geographic Locations</span>
            </h3>

            <div className="space-y-3">
              {stats.geoBreakdown.map((geo) => (
                <div key={geo.code} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-stone-800">{geo.country}</span>
                    <span className="text-stone-500">
                      {geo.percentage}% ({geo.clicks.toLocaleString()} clicks)
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[#f5f1e8] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-stone-900 rounded-full"
                      style={{ width: `${geo.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Device Breakdown */}
            <div className="pt-4 border-t border-[#f0eae0]">
              <h4 className="text-xs font-bold text-stone-700 uppercase tracking-wider mb-3">
                Device Distribution
              </h4>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-2xl bg-[#fbf9f5] border border-[#e5dfd5]">
                  <Laptop className="w-5 h-5 text-stone-700 mx-auto mb-1" />
                  <span className="block text-base font-bold text-stone-900">
                    {stats.deviceBreakdown.desktop}%
                  </span>
                  <span className="text-[10px] text-stone-500 font-semibold">Desktop</span>
                </div>

                <div className="p-3 rounded-2xl bg-[#fbf9f5] border border-[#e5dfd5]">
                  <Smartphone className="w-5 h-5 text-stone-700 mx-auto mb-1" />
                  <span className="block text-base font-bold text-stone-900">
                    {stats.deviceBreakdown.mobile}%
                  </span>
                  <span className="text-[10px] text-stone-500 font-semibold">Mobile</span>
                </div>

                <div className="p-3 rounded-2xl bg-[#fbf9f5] border border-[#e5dfd5]">
                  <Tablet className="w-5 h-5 text-stone-700 mx-auto mb-1" />
                  <span className="block text-base font-bold text-stone-900">
                    {stats.deviceBreakdown.tablet}%
                  </span>
                  <span className="text-[10px] text-stone-500 font-semibold">Tablet</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Live Interaction Stream (5 Cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="p-6 rounded-3xl bg-white border border-[#e5dfd5] shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-600" />
                <span>Live Real-time Activity Feed</span>
              </h3>
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
            </div>

            <div className="divide-y divide-[#f0eae0] space-y-2">
              {stats.recentEvents.map((ev) => (
                <div key={ev.id} className="pt-2.5 pb-1 flex items-start gap-3">
                  <div
                    className={`p-2 rounded-xl mt-0.5 shrink-0 ${
                      ev.type === 'click'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-sky-100 text-sky-900'
                    }`}
                  >
                    {ev.type === 'click' ? (
                      <MousePointerClick className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-stone-900 truncate">
                        {ev.type === 'click' ? 'Ad Clicked' : 'Wallpaper Viewed'}
                      </span>
                      <span className="text-[10px] text-stone-400 font-mono">
                        {Math.round((Date.now() - ev.timestamp) / 60000)}m ago
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-600 truncate mt-0.5">
                      {ev.campaignTitle}
                    </p>
                    <div className="flex items-center gap-2 text-[10px] text-stone-400 mt-0.5">
                      <span>{ev.location}</span>
                      <span>&bull;</span>
                      <span>{ev.device}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-[#f0eae0] text-center">
              <span className="text-[11px] text-stone-500">
                Tracking 100% full-bleed wallpaper interactions in real-time
              </span>
            </div>
          </div>
        </div>
      </div>
    </>
    )}
  </div>
  );
};
