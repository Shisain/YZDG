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
  
  const hasVotes = items.some((item) => item.voteCount > 0);

  if (items.length === 0 || !hasVotes) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-lg font-semibold">票数前 15 饼图</h2>
        <p className="mt-2 text-sm text-slate-500">
          {items.length === 0 ? '暂无候选歌曲。' : '还没有投票，先去下面投一票吧。'}
        </p>
      </section>
    );
  }

  
  
  const data = items.map((item) => ({
    name: item.id,
    value: item.voteCount,
    title: item.title,
    platform: item.platform === 'netease' ? '网易云' : 'B站',
    coverUrl: item.coverUrl,
  }));

  const option = {
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'item',
      formatter: (p: any) => {
        const row = p.data ?? {};
        return `${row.title ?? p.name}<br/>平台：${row.platform ?? ''}<br/>票数：${p.value}`;
      },
    },
    legend: {
      type: 'scroll',
      orient: typeof window !== 'undefined' && window.innerWidth < 640 ? 'horizontal' : 'vertical',
      right: typeof window !== 'undefined' && window.innerWidth < 640 ? 'auto' : 0,
      left: typeof window !== 'undefined' && window.innerWidth < 640 ? 'center' : 'auto',
      top: typeof window !== 'undefined' && window.innerWidth < 640 ? 'auto' : 20,
      bottom: typeof window !== 'undefined' && window.innerWidth < 640 ? 0 : 20,
      textStyle: { color: '#334155', width: 180, overflow: 'truncate' },
      formatter: (name: string) => {
        const row = data.find((d) => d.name === name);
        return `${row?.title ?? name}（${row?.value ?? 0}）`;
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
          borderColor: '#ffffff',
          borderWidth: 2,
        },
        label: {
          color: '#334155',
          formatter: (p: any) => `${p.data?.title ?? p.name}: ${p.value}`,
        },
        data,
      },
    ],
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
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