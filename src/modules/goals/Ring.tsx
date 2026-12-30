import './goals.css'

/** A share from 0 to 1 as a ring with the percentage in it. Null draws an empty ring. */
export default function Ring({ share }: { share: number | null }) {
  return (
    <span className="goal-ring" aria-hidden="true">
      <svg viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="17" />
        <circle cx="20" cy="20" r="17" pathLength="1" className="is-share" style={{ strokeDashoffset: 1 - (share ?? 0) }} opacity={share ? 1 : 0} />
      </svg>
      <span>{share === null ? '' : `${Math.floor(share * 100)}%`}</span>
    </span>
  )
}
