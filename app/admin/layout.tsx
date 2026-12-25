// 管理后台信息密度高、表单与状态标签多，使用独立浅色底，
// 避免全局海报背景影响大量描边控件的对比度。
export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-slate-100">
      {children}
    </div>
  );
}
