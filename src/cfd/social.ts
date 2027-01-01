// Tylko nazwy profili. Nie bierzemy adresu URL, nicku gracza ani numeru konta Google.
export function socialUrl(platform: string, handle: string) {
  if (platform === 'Twitch' && /^[a-z0-9_]{2,25}$/i.test(handle)) return 'https://www.twitch.tv/' + handle
  if (platform === 'Kick' && /^[a-z0-9_-]{1,39}$/i.test(handle)) return 'https://kick.com/' + handle
  if (platform === 'X' && /^[a-z0-9_]{1,15}$/i.test(handle)) return 'https://x.com/' + handle
  if (platform === 'Discord' && /^\d{17,20}$/.test(handle)) return 'https://discord.com/users/' + handle
  if (platform === 'YouTube' && /^[\p{L}\p{N}][\p{L}\p{N}._-]{1,28}[\p{L}\p{N}]$/u.test(handle))
    return 'https://www.youtube.com/@' + encodeURIComponent(handle)
}
