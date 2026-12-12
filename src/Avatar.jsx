export default function Avatar({ player, size = 48, className = '' }) {
  const name = player?.name || '?'
  if (player?.photo) {
    return <img className={`avatar ${className}`} src={player.photo} alt={name} style={{ width: size, height: size }} />
  }
  const initials = name.trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()
  return (
    <div className={`avatar initials ${className}`} style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {initials}
    </div>
  )
}
