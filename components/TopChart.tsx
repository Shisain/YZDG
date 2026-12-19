'use client';

import dynamic from 'next/dynamic';

const ReactECharts = dynamic(() => import('echarts-for-react'), {
  ssr: false,
});

export type ChartItem = {
  id: string;
  title: string;
  artist?: string | null;
  platform: string;
  coverUrl?: string | null;
  voteCount: number;
};

export default function TopChart({ items }: { items: ChartItem[] }) {
  if (items.length === 0) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-xl">
        <h2 className="text-lg font-semibold">票数前 15 饼图</h2>
        <p className="mt-2 text-sm text-slate-400">暂无候选歌曲。</p>
      </section>
    );
  }

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'item',
      formatter: (p: any) => {
        const platform = p.data?.platform || '';
        return `${p.name}<br/>平台：${platform}<br/>票数：${p.value}`;
      },
    },
    legend: {
      type: 'scroll',
      orient: 'vertical',
      right: 0,
      top: 20,
      bottom: 20,
      textStyle: { color: '#cbd5e1', width: 180, overflow: 'truncate' },
      formatter: (name: string) => {
        const item = items.find((i) => i.title === name);
        return `${name}（${item?.voteCount ?? 0}）`;
      },
    },
    series: [
      {
        name: '票数',
        type: 'pie',
        radius: ['35%', '68%'],
        center: ['38%', '50%'],
        avoidLabelOverlap: true,
        itemStyle: {
          borderColor: '#0f172a',
          borderWidth: 2,
        },
        label: {
          color: '#e2e8f0',
          formatter: '{b}: {c}',
        },
        data: items.map((item) => ({
          name: item.title,
          value: item.voteCount,
          platform: item.platform === 'netease' ? '网易云' : 'B站',
          coverUrl: item.coverUrl,
        })),
      },
    ],
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-xl">
      <h2 className="mb-2 text-lg font-semibold">票数前 15 饼图</h2>
      <ReactECharts
        option={option}
        style={{ height: 380, width: '100%' }}
        notMerge
        lazyUpdate
      />
    </section>
  );
}