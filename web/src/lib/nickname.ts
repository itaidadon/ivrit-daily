// The learner's nickname ("How should we call you?"). Privacy rule (spec): names never go into the
// learning tables, which are keyed only to the learner code. The nickname lives on this device and,
// for accounts, in the sign-in account's own metadata (Supabase Auth), next to the email.
export const NICKNAME_KEY = 'ivrit.nickname'
export const NICKNAME_MAX = 30

export function cleanNickname(s: string): string {
  return s.replace(/\s+/g, ' ').trim().slice(0, NICKNAME_MAX)
}

export function getNickname(store: Storage = localStorage): string {
  try {
    return store.getItem(NICKNAME_KEY) ?? ''
  } catch {
    return ''
  }
}

export function setNicknameLocal(n: string, store: Storage = localStorage) {
  try {
    const c = cleanNickname(n)
    if (c) store.setItem(NICKNAME_KEY, c)
    else store.removeItem(NICKNAME_KEY)
  } catch {
    /* storage blocked: the app just won't greet by name */
  }
}
