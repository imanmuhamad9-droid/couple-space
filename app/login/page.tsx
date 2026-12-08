import { LoginForm } from '@/components/LoginForm'

export default function LoginPage() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[430px] flex-col justify-center px-4">
      <h1 className="text-[28px] font-bold leading-tight">Masuk</h1>
      <p className="mb-5 mt-1 text-sm text-muted">Aplikasi ini pribadi. Masukkan password.</p>
      <LoginForm />
    </div>
  )
}
