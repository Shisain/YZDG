'use client';

import { useState } from 'react';

type DialogKind = 'guide' | 'privacy' | null;

const GUIDE_SECTIONS = [
  {
    title: '访问与账号',
    lines: [
      '请复制完整网址（含末尾 sharecode 参数）打开；关闭网页后不保留登录信息，下次需重新输入账号密码。',
      '账号为 6 位数字：24 级仅 31–38 班、25 级仅 21–28 班、26 级仅 11–18 班，班内序号 01–46，共 1104 个。',
      '初始密码等于账号名，首次登录必须先修改密码，改密后才能点歌和投票。',
    ],
  },
  {
    title: '点歌与投票',
    lines: [
      '搜索歌曲并选中后发起点歌投票；每个账号 30 天内最多发起 1 次点歌、投票 1 次，不能给自己点的歌投票。',
      '新歌需管理员审核，通过后进入候选列表与票数前 15 饼图；未通过的不进饼图，会通知提交者并滚动公示。',
      '主页「我的 30 天记忆」可查看自己最近 30 天点过与投过的歌及审核状态。',
      '同一 IP 最多同时登录 3 个账号；违规账号可能被封禁若干天或永久封禁。',
    ],
  },
  {
    title: '支持设备',
    lines: [
      '安卓、华为（含 HarmonyOS）、苹果手机、Windows / Mac 电脑，以及微信、钉钉内置浏览器均可正常使用。',
    ],
  },
];

const PRIVACY_SECTIONS = [
  {
    title: '我们收集的信息',
    lines: [
      '账号名与密码：密码使用 scrypt 加随机盐哈希存储，服务器不保存明文密码。',
      '登录会话：使用浏览器会话级 Cookie，关闭网页即失效；另有一个匿名设备标识 Cookie 用于 30 天点歌与投票去重。',
      'IP 地址与登录时间：用于登录限流、每 IP 账号数限制、封禁判定与管理员新 IP 审批。',
      '点歌、投票记录与审核状态：用于候选列表、饼图统计、未通过通知与「我的 30 天记忆」。',
    ],
  },
  {
    title: '信息的使用与保护',
    lines: [
      '仅用于本站点内部合规点歌、投票、审核与安全管理，不向第三方出售或公开。',
      '数据库全部表已开启行级安全策略（RLS），收回匿名直连权限，仅通过服务端密钥保护的接口访问。',
      '账号、IP 与点歌来源等信息仅管理员凭对应层级 Token 可在管理页查看；普通用户只能看到公开歌名、歌手、票数与未通过公示。',
      '过期会话、投票与歌曲按 30 天周期自动清理；审核未通过的歌曲最多保留 30 天。',
    ],
  },
  {
    title: '你的权利',
    lines: [
      '可随时修改密码、退出登录；如需查询、更正或删除个人数据，请联系管理员处理。',
      '本隐私政策自 2026 年 12 月 26 日起生效，如有调整会在页面内更新。',
    ],
  },
];

export default function InfoDialogs() {
  const [open, setOpen] = useState<DialogKind>(null);
  const sections = open === 'privacy' ? PRIVACY_SECTIONS : GUIDE_SECTIONS;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 text-sm sm:justify-end">
        <button
          type="button"
          onClick={() => setOpen('guide')}
          className="rounded-full border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:border-cyan-500 hover:text-cyan-700"
        >
          使用说明
        </button>
        <button
          type="button"
          onClick={() => setOpen('privacy')}
          className="rounded-full border border-slate-300 bg-white px-3 py-1 font-medium text-slate-700 hover:border-cyan-500 hover:text-cyan-700"
        >
          隐私政策
        </button>
      </div>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={() => setOpen(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-lg font-semibold text-slate-900">
                {open === 'privacy' ? '隐私政策' : '普通用户使用说明'}
              </h2>
              <button
                type="button"
                onClick={() => setOpen(null)}
                className="rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-500 hover:text-slate-900"
              >
                关闭
              </button>
            </div>
            <div className="mt-4 space-y-4 text-sm leading-6 text-slate-600">
              {sections.map((section) => (
                <section key={section.title}>
                  <h3 className="font-semibold text-slate-900">{section.title}</h3>
                  <ul className="mt-1 list-disc space-y-1 pl-5">
                    {section.lines.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            <div className="mt-5 text-right">
              <button
                type="button"
                onClick={() => setOpen(null)}
                className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
              >
                我知道了
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
