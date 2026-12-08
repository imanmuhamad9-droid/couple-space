'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { masuk } from '@/app/actions/masuk'
import { useFeedback } from './Feedback'
import { Field, inputCls, SubmitButton } from './ui'

export function LoginForm() {
  const { track } = useFeedback()
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const r = await track(masuk(password), undefined, 'Memeriksa...')
    setBusy(false)
    if (r.ok) {
      router.replace('/rencana')
      router.refresh()
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Password">
        <input
          required
          autoFocus
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={inputCls}
        />
      </Field>
      <SubmitButton busy={busy}>Masuk</SubmitButton>
    </form>
  )
}
