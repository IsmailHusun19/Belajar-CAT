/**
 * Logo geometris modern SiapCAT: bingkai ujian CAT minimalis dengan centang lulus yang menembus sudut kanan atas.
 */
export default function BrandLogo({ className = 'h-8 w-8' }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="10" fill="#10B981" />
      <rect
        x="0.75"
        y="0.75"
        width="34.5"
        height="34.5"
        rx="9.25"
        stroke="#6EE7B7"
        strokeOpacity="0.35"
        strokeWidth="1.5"
      />
      <path
        d="M20.5 10.5H13.5C11.8431 10.5 10.5 11.8431 10.5 13.5V22.5C10.5 24.1569 11.8431 25.5 13.5 25.5H22.5C24.1569 25.5 25.5 24.1569 25.5 22.5V17"
        stroke="#052016"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14.5 18.2L17.9 21.6L26.8 11.4"
        stroke="#052016"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
