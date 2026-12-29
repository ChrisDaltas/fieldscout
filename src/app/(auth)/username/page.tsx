'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  PLACEHOLDER_USERNAME_REGEX,
  USERNAME_REGEX,
  validateUsername,
} from '@/lib/auth/username-contract'
import { createBrowserClient } from '@/lib/supabase/client'
import { takeAfterSignUp } from '@/utils/after-sign-up'


export default function UsernamePage() {
  const router = useRouter()
  const supabase = createBrowserClient()

  const [username, setUsername] = useState('')

  // Q7.2 (spec v2.8.1): usernames are permanent after explicit selection —
  // this page is the ONE sanctioned selection write. Users who already
  // selected get routed out; only placeholder holders may use it.
  useEffect(() => {
    let cancelled = false
    const gate = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) return
      const { data: profile } = await supabase
        .from('profiles')
        .select('username')
        .eq('id', user.id)
        .maybeSingle()
      if (!cancelled && profile && !PLACEHOLDER_USERNAME_REGEX.test(profile.username)) {
        router.replace(takeAfterSignUp())
      }
    }
    gate()
    return () => {
      cancelled = true
    }
  }, [supabase, router])
  const [validationError, setValidationError] = useState<string | null>(null)
  const [isAvailable, setIsAvailable] = useState<boolean | null>(null)
  const [isChecking, setIsChecking] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const checkAvailability = useCallback(
    async (value: string) => {
      if (!USERNAME_REGEX.test(value)) {
        setIsAvailable(null)
        return
      }

      setIsChecking(true)
      const { data } = await supabase
        .from('profiles')
        .select('id')
        .eq('username', value.toLowerCase())
        .maybeSingle()

      setIsAvailable(!data)
      setIsChecking(false)
    },
    [supabase]
  )

  // Debounced availability check (400ms)
  useEffect(() => {
    const err = validateUsername(username)
    setValidationError(username.length > 0 ? err : null)
    setIsAvailable(null)

    if (err || username.length === 0) return

    const timer = setTimeout(() => {
      checkAvailability(username)
    }, 400)

    return () => clearTimeout(timer)
  }, [username, checkAvailability])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (validationError || !isAvailable) return

    setIsSubmitting(true)

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setError('You must be signed in')
      setIsSubmitting(false)
      return
    }

    // Belt for the mount gate: the write itself only applies while the row
    // still holds the pre-selection placeholder (Q7.2 — one selection write).
    // Only the handle is written. FieldScout stores no name for a person
    // (ruling 2026-08-05) — the username is the whole public identity.
    const { data: updated, error: updateError } = await supabase
      .from('profiles')
      .update({
        username: username.toLowerCase(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id)
      .filter('username', 'match', PLACEHOLDER_USERNAME_REGEX.source)
      .select('id')

    if (!updateError && (updated?.length ?? 0) === 0) {
      // Nothing was written. Do NOT assume success — a username is permanent
      // and is what share links are built from, so silently continuing would
      // strand the user on a generated handle they never agreed to (this is
      // exactly how a choice was lost in production, twice, on 2026-08-05).
      // Re-read to find out WHY, and only proceed if it was genuinely already
      // claimed by this account.
      const { data: current } = await supabase
        .from('profiles')
        .select('username')
        .eq('id', user.id)
        .maybeSingle()

      if (current && !PLACEHOLDER_USERNAME_REGEX.test(current.username)) {
        // Already chosen (e.g. a second tab) — nothing to do.
        router.replace(takeAfterSignUp())
        return
      }

      setError(
        "We couldn't save that username. Please try again — you haven't been assigned one yet.",
      )
      setIsSubmitting(false)
      return
    }

    if (updateError) {
      setError(
        updateError.code === '23505'
          ? 'Username is already taken'
          : updateError.message
      )
      setIsSubmitting(false)
      return
    }

    router.push(takeAfterSignUp())
    router.refresh()
  }

  const showStatus = username.length > 0 && !validationError
  const statusIcon = isChecking ? (
    <Icon name="dots" size={13} className="text-n-6" />
  ) : isAvailable === true ? (
    <Icon name="check" size={13} className="text-positive-strong" />
  ) : isAvailable === false ? (
    <Icon name="close" size={13} className="text-negative-strong" />
  ) : null

  return (
    <Card>
      <CardHeader className="min-h-0 border-0 px-[19px] pb-0 pt-[19px]">
        <CardTitle className="text-[24px] font-bold tracking-[-0.03em]">Choose your username</CardTitle>
      </CardHeader>
      <form onSubmit={handleSubmit}>
        <CardContent className="space-y-3.5 px-[19px] pb-[19px] pt-2">
          <p className="text-[11px] font-medium text-n-3">
            This is how other scouts will find you
          </p>
          {error && (
            <div className="flex items-center gap-2 rounded-md bg-negative-soft px-2.5 py-2 text-[11px] font-semibold text-negative-strong">
              <Icon name="info-circle" size={13} className="shrink-0" />
              {error}
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="username">Username</Label>
            <div className="relative">
              <Input
                id="username"
                type="text"
                placeholder="your_username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                minLength={5}
                maxLength={20}
                autoComplete="username"
                autoFocus
                className="pr-10"
              />
              {showStatus && (
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
                  {statusIcon}
                </div>
              )}
            </div>
            {validationError && (
              <p className="text-[10px] font-semibold text-negative-strong">
                {validationError}
              </p>
            )}
            {!validationError && isAvailable === false && (
              <p className="text-[10px] font-semibold text-negative-strong">
                Username is taken
              </p>
            )}
            {!validationError && isAvailable === true && (
              <p className="text-[10px] font-semibold text-positive-strong">
                Username is available
              </p>
            )}
            <p className="text-[10px] font-medium text-n-6">
              5–20 characters. Letters, numbers, and underscores. Usernames are permanent.
            </p>
          </div>
          <div className="pt-1">
            <Button
              variant="blue"
              type="submit"
              className="w-full"
              disabled={isSubmitting || !isAvailable || !!validationError}
            >
              {isSubmitting ? 'Claiming…' : 'Continue'}
            </Button>
          </div>
        </CardContent>
      </form>
    </Card>
  )
}
