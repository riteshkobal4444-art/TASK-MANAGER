interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: { box: 'w-8 h-8 rounded', svg: 18 },
  md: { box: 'w-9 h-9 rounded', svg: 20 },
  lg: { box: 'w-12 h-12 rounded-md', svg: 26 },
} as const;

export function BrandMark({ size = 'md' }: BrandMarkProps) {
  const cfg = SIZE_CLASSES[size];
  return (
    <div
      className={`${cfg.box} bg-gradient-to-b from-[#f4f8ff] to-[#e4eeff] flex items-center justify-center border border-primary/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_2px_8px_-4px_rgba(0,83,166,0.28)] shrink-0 transition-transform duration-200`}
      aria-hidden="true"
    >
      <svg
        width={cfg.svg}
        height={cfg.svg}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M14 3.5C8.201 3.5 3.5 8.201 3.5 14C3.5 19.799 8.201 24.5 14 24.5C19.799 24.5 24.5 19.799 24.5 14"
          stroke="#046BD2"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M14 8.5C10.962 8.5 8.5 10.962 8.5 14C8.5 17.038 10.962 19.5 14 19.5C17.038 19.5 19.5 17.038 19.5 14H14"
          stroke="#0053A6"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="21.5" cy="6.5" r="2.2" fill="#006A61" />
      </svg>
    </div>
  );
}
