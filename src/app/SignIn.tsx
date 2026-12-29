import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../data/supabaseClient'
import { Button, Field, Panel } from '../ui'
import './signin.css'

// Google sends a failed sign-in back in the address. Only its kind is read: its words are never shown.
function redirectError(): string {
  const all = [new URLSearchParams(location.search), new URLSearchParams(location.hash.slice(1))]
  const get = (key: string) => all.map(p => p.get(key)).find(v => v !== null)
  const error = get('error')
  if (error === undefined && get('error_description') === undefined) return ''
  return error === 'access_denied' && !get('error_code')
    ? 'Google sign-in was cancelled.'
    : 'Google sign-in did not work. Please try again.'
}

export default function SignIn() {
  const [error, setError] = useState(redirectError)

  useEffect(() => {
    if (redirectError()) history.replaceState(history.state, '', location.pathname)
  }, [])

  async function google() {
    setError('')
    const { error } = await supabase!.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${location.origin}/` } })
    if (error) setError('Google sign-in did not work. Please try again.')
  }

  return (
    <main className="signin">
      <p className="signin-name">Life tracker</p>
      <h1>Classes, deadlines, habits and workouts, on one calm page.</h1>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="signin-actions">
        {supabase
          ? <Button variant="solid" onClick={google}>Continue with Google</Button>
          : <p>Sign-in is not set up on this copy. The demo still works.</p>}
        <a className="btn btn-quiet" href="/demo">Try the demo</a>
      </div>
      <p className="signin-dim">Google shares only your name, email address and picture.</p>
      {import.meta.env.DEV && supabase && <TestSignIn />}
    </main>
  )
}

// Development only (left out of production builds): check the app without a Google account.
function TestSignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const create = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'create'
    setError('')
    const credentials = { email: email.trim(), password }
    const { error } = create ? await supabase!.auth.signUp(credentials) : await supabase!.auth.signInWithPassword(credentials)
    if (error) setError(error.message)
  }

  return (
    <Panel title="For testing only">
      <form onSubmit={submit}>
        <Field label="Test email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
        <Field label="Test password" type="password" autoComplete="current-password" required minLength={6} value={password} error={error}
          onChange={e => setPassword(e.target.value)} />
        <div className="signin-actions">
          <Button type="submit" value="in">Sign in with email</Button>
          <Button type="submit" value="create">Create test account</Button>
        </div>
      </form>
    </Panel>
  )
}
