import { assetUrl } from '../lib/api';

const AVATAR_SIZES = {
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-12 w-12 text-base',
  xl: 'h-16 w-16 text-xl'
};

const AVATAR_COLORS = [
  'bg-teal-100 text-teal-800',
  'bg-indigo-100 text-indigo-800',
  'bg-amber-100 text-amber-800',
  'bg-rose-100 text-rose-800',
  'bg-cyan-100 text-cyan-800'
];

export default function Avatar({
  user,
  name,
  size = 'md',
  online = false,
  ring = false
}) {
  const label = String(
    name ||
    user?.display_name ||
    user?.title ||
    'Nova'
  ).trim() || 'Nova';

  const image = user?.avatar_url || user?.avatarUrl || null;

  const sizeClass = AVATAR_SIZES[size] || AVATAR_SIZES.md;

  const colorIndex =
    (label.charCodeAt(0) || 0) % AVATAR_COLORS.length;

  const colorClass = AVATAR_COLORS[colorIndex];

  const initials = label
    .split(/\s+/)
    .filter(Boolean)
    .map(part => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const imageSource = image ? assetUrl(image) : null;

  return (
    <span
      className={`
        relative inline-flex shrink-0 select-none
        items-center justify-center overflow-visible
        rounded-2xl
        ${sizeClass}
        ${ring ? 'ring-4 ring-white' : ''}
        ${imageSource ? 'bg-slate-100' : colorClass}
      `}
      title={label}
      aria-label={label}
    >
      {imageSource ? (
        <img
          src={imageSource}
          alt={label}
          loading="lazy"
          draggable="false"
          className="
            h-full w-full rounded-2xl
            object-cover
          "
        />
      ) : (
        <span className="font-display font-extrabold">
          {initials || 'N'}
        </span>
      )}

      {online && (
        <i
          className="
            absolute -bottom-0.5 -right-0.5
            h-3.5 w-3.5 rounded-full
            border-[3px] border-white
            bg-emerald-500
          "
          aria-label="En ligne"
          title="En ligne"
        />
      )}
    </span>
  );
}