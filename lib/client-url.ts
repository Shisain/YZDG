export const SHARE_CODE = process.env.NEXT_PUBLIC_SHARE_CODE || '';

export function withShareCode(path: string): string {
  const [base, query = ''] = path.split('?');
  const params = new URLSearchParams(query);
  if (!params.get('sharecode')) {
    params.set('sharecode', SHARE_CODE);
  }
  return `${base}?${params.toString()}`;
}
