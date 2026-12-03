import type { ReactNode } from 'react'

// Two-column layout from the Figma: form on the left, school photo and logo on the right.
export default function AuthSplit({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen md:grid-cols-[34%_1fr]">
      <div className="flex flex-col justify-center bg-white px-10 py-10">{children}</div>
      <div
        className="relative hidden md:block"
        style={{ background: "url('/tapat-bg.png') center/cover no-repeat, #dfeae3" }}
      >
        <div className="absolute inset-0 bg-white/55 backdrop-blur-sm" />
        <img src="/tapat-logo-transparent.png" alt="TAPAT" className="relative mx-auto mt-10 h-72" />
      </div>
    </div>
  )
}
