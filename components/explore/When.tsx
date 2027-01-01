'use client';
/** Goes to one day or one month of a list. */
import { useRouter } from 'next/navigation';
import { Pick } from '@/components/controls';

export function When({ value, options }: { value: string; /** What it is, its name, and where it leads. The first one is every day. */ options: [id: string, name: string, href: string][] }) {
  const router = useRouter();
  return <Pick className="x-when" label="Any day" value={value} onChange={v => router.push(options.find(o => o[0] === v)![2], { scroll: false })} options={options.slice(1).map(([id, name]) => [id, name])} />;
}
