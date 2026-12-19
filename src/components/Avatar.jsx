import { assetUrl } from '../lib/api';

export default function Avatar({ user, name, size = 'md', online = false, ring = false }) {
  const label = name || user?.display_name || user?.title || 'Nova';
  const image = user?.avatar_url || user?.avatarUrl;
  const sizeClass = size === 'xl' ? 'h-16 w-16 text-xl' : size === 'lg' ? 'h-12 w-12 text-base' : size === 'sm' ? 'h-9 w-9 text-xs' : 'h-11 w-11 text-sm';
  const palette = ['bg-teal-100 text-teal-800', 'bg-indigo-100 text-indigo-800', 'bg-amber-100 text-amber-800', 'bg-rose-100 text-rose-800', 'bg-cyan-100 text-cyan-800'];
  const color = palette[(label.charCodeAt(0) || 0) % palette.length];
  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center rounded-2xl ${sizeClass} ${ring ? 'ring-4 ring-white' : ''} ${!image ? color : 'bg-slate-100'}`}>
      {image ? <img src={assetUrl(image)} alt={label} className="h-full w-full rounded-2xl object-cover" /> : <span className="font-display font-extrabold">{label.split(' ').map(part => part[0]).slice(0, 2).join('').toUpperCase()}</span>}
      {online && <i className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-[3px] border-white bg-emerald-500" />}
    </span>
  );
}
