import { useState, type ReactNode } from 'react'

export default function AuthBackground({ children, large = false }: { children: ReactNode; large?: boolean }) {
  const [logoOk, setLogoOk] = useState(true)
  return (
    <div
      className="relative min-h-screen"
      style={{ background: "url('/tapat-bg.png') center/cover no-repeat, linear-gradient(160deg, #cfe3d6, #e8f1ec)" }}
    >
      <div className="absolute inset-0 bg-white/55 backdrop-blur-sm" />
      <div className="relative z-10 flex min-h-screen flex-col items-center px-4 pt-12">
        {logoOk ? (
          <img
            src="/tapat-logo-transparent.png"
            alt="TAPAT"
            className={large ? 'h-72' : 'h-56'}
            onError={() => setLogoOk(false)}
          />
        ) : (
          <h1 className="text-7xl font-extrabold tracking-[0.2em] text-title">TAPAT</h1>
        )}
        {children}
      </div>
    </div>
  )
}
