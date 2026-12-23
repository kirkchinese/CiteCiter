import { markdown, readProfile, type Focus, type ProfileBody } from '../../shared/profile.ts'

/** A style change never accepts a draft argument. Only the explicit background Save path may send new text. */
export function styleChange(file: ProfileBody, focus: Focus) {
  const { background } = readProfile(file.text)
  return { name: file.name, revision: file.revision, text: markdown('profile', 'profile', background, focus) }
}
