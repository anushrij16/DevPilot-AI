import type { ReactNode } from 'react'

export type IconName =
  | 'grid'
  | 'repo'
  | 'files'
  | 'bug'
  | 'shield'
  | 'wand'
  | 'test'
  | 'sparkles'
  | 'book'
  | 'git-pull'
  | 'settings'
  | 'chevron-right'
  | 'chevrons-up-down'
  | 'panel-left'
  | 'more'
  | 'menu'
  | 'search'
  | 'bell'
  | 'brand'
  | 'arrow-up-right'
  | 'arrow-right'
  | 'plus'
  | 'clock'
  | 'check'
  | 'external'
  | 'download'
  | 'refresh'
  | 'filter'
  | 'code'
  | 'copy'
  | 'play'
  | 'shield-check'
  | 'git-branch'
  | 'circle-help'
  | 'x'
  | 'activity'

const paths: Record<IconName, ReactNode> = {
  grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
  repo: <><path d="M5 3.5h11l3 3v14H5a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z" /><path d="M16 3.5v4h4M8 12h8M8 16h6" /></>,
  files: <><path d="M8 4h11v16H8z" /><path d="M5 7H4v14h11v-1M11 8h5M11 12h5M11 16h3" /></>,
  bug: <><path d="M8 8h8v9a4 4 0 0 1-8 0V8ZM9 8a3 3 0 0 1 6 0M5 12h3M16 12h3M5 17h3M16 17h3M8 5 6 3M16 5l2-2" /><path d="M12 12v5" /></>,
  shield: <><path d="M12 3 20 6v5c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10V6l8-3Z" /><path d="m9 12 2 2 4-4" /></>,
  wand: <><path d="m4 20 11-11M13 5l1-2 1 2 2 1-2 1-1 2-1-2-2-1 2-1ZM19 13l.7-1.3L21 11l-1.3-.7L19 9l-.7 1.3L17 11l1.3.7L19 13ZM5 4l.7-1.3L7 2l-1.3-.7L5 0l-.7 1.3L3 2l1.3.7L5 4Z" /><path d="m3 17 4 4" /></>,
  test: <><path d="M9 3h6M10 3v6l-5 8a3 3 0 0 0 2.5 4.5h9A3 3 0 0 0 19 17l-5-8V3" /><path d="M8 15h8M10 18h4" /></>,
  sparkles: <><path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3Z" /><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15ZM5 3l.7 2.3L8 6l-2.3.7L5 9l-.7-2.3L2 6l2.3-.7L5 3Z" /></>,
  book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5v-12Z" /><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20M8 7h8M8 10h6" /></>,
  'git-pull': <><circle cx="7" cy="6" r="2.5" /><circle cx="7" cy="18" r="2.5" /><circle cx="17" cy="18" r="2.5" /><path d="M7 8.5v7M17 15.5v-5a4 4 0 0 0-4-4h-1" /><path d="m14 4 3-3 3 3" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.3 1-1.5 2.6-1.6-.6a8 8 0 0 1-1.8 1l-.3 1.8h-3l-.3-1.8a8 8 0 0 1-1.8-1l-1.6.6-1.5-2.6 1.3-1a7 7 0 0 1 0-2l-1.3-1 1.5-2.6 1.6.6a8 8 0 0 1 1.8-1l.3-1.8h3l.3 1.8a8 8 0 0 1 1.8 1l1.6-.6 1.5 2.6-1.3 1a7 7 0 0 1-.1 1.9Z" transform="translate(-1 -1)" /></>,
  'chevron-right': <path d="m9 18 6-6-6-6" />,
  'chevrons-up-down': <><path d="m7 15 5 5 5-5M7 9l5-5 5 5" /></>,
  'panel-left': <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></>,
  more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
  search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4 4" /></>,
  bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
  brand: <><path d="M5 17.5 12 4l7 13.5H5Z" /><path d="M9.5 13h5M12 17.5v3" /><circle cx="12" cy="11" r="1.3" /></>,
  'arrow-up-right': <><path d="M7 17 17 7M7 7h10v10" /></>,
  'arrow-right': <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  external: <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6" /></>,
  download: <><path d="M12 3v12M7 10l5 5 5-5M5 20h14" /></>,
  refresh: <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.5 9a7 7 0 0 1 12-2L20 12M4 12l2.5 5a7 7 0 0 0 12-2" /></>,
  filter: <><path d="M4 6h16M7 12h10M10 18h4" /></>,
  code: <><path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>,
  play: <path d="m8 5 12 7-12 7V5Z" />,
  'shield-check': <><path d="M12 3 20 6v5c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10V6l8-3Z" /><path d="m9 12 2 2 4-4" /></>,
  'git-branch': <><circle cx="6" cy="4" r="2" /><circle cx="6" cy="20" r="2" /><circle cx="18" cy="7" r="2" /><path d="M6 6v12M18 9a6 6 0 0 1-6 6H6" /></>,
  'circle-help': <><circle cx="12" cy="12" r="9" /><path d="M9.6 9a2.5 2.5 0 1 1 4.5 1.5c-1.2 1.4-2.1 1.5-2.1 3M12 17h.01" /></>,
  x: <><path d="m18 6-12 12M6 6l12 12" /></>,
  activity: <path d="M3 12h4l3-8 4 16 3-8h4" />,
}

interface IconProps {
  name: IconName
  size?: number
  className?: string
}

function Icon({ name, size = 18, className }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      height={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      viewBox="0 0 24 24"
      width={size}
    >
      {paths[name]}
    </svg>
  )
}

export default Icon
