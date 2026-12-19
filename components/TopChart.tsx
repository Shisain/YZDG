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
  // 票数为 0 时饼图会画成一个整圆，看起来像“占比 100%”，这里直接给空状态
  const hasVotes = items.some((item) => item.voteCount > 0);

  if (items.length === 0 || !hasVotes) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-xl">
        <h2 className="text-lg font-semibold">票数前 15 饼图</h2>
        <p className="mt-2 text-sm text-slate-400">
          {items.length === 0 ? '暂无候选歌曲。' : '还没有投票，先去下面投一票吧。'}
        </p>
      </section>
    );
  }

  // ECharts 用 name 作为数据项的唯一标识：同名数据会被图例联动、标签互相覆盖，
  // 因此 name 用歌曲 id 保证唯一，展示文案统一在 formatter 里按 name 回查。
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
      orient: 'vertical',
      right: 0,
      top: 20,
      bottom: 20,
      textStyle: { color: '#cbd5e1', width: 180, overflow: 'truncate' },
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
          borderColor: '#0f172a',
          borderWidth: 2,
        },
        label: {
          color: '#e2e8f0',
          formatter: (p: any) => `${p.data?.title ?? p.name}: ${p.value}`,
        },
        data,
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