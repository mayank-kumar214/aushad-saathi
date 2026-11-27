type BrandMarkProps = {
  className?: string
}

export function BrandMark({ className = "h-7 w-7" }: BrandMarkProps) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="32" height="32" rx="9" fill="#0B746A" />
      <g transform="rotate(-42 15.5 17)">
        <rect x="7.5" y="12" width="16" height="10" rx="5" fill="white" />
        <path d="M15.5 12v10" stroke="#0B746A" strokeWidth="1.5" />
      </g>
      <path d="M23.5 6.5v5m-2.5-2.5h5" stroke="white" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}
