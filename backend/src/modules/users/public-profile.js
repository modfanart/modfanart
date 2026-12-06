// What a visitor may see of users.profile on /artist/<username>.
//
// users.profile is a free-form JSON blob: PATCH /users/me spreads whatever the
// client sends into it, and admin tools merge into it too. GET
// /users/by-username/:username used to return it whole to anyone, so any
// value stored there (now or later) became public. Visitors get this
// allowlist; the owner still gets the full blob.
//
// No db/config dependency so it can be unit tested on its own.

const PUBLIC_PROFILE_KEYS = [
  'display_name',
  'twitter',
  'instagram',
  'linkedin',
  'youtube',
  'tiktok',
  'behance',
  'artstation',
  'deviantart',
];

const MAX_LEN = 300;

function publicProfileFields(profile) {
  const out = {};
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) return out;
  for (const key of PUBLIC_PROFILE_KEYS) {
    const value = profile[key];
    if (typeof value !== 'string') continue;
    const v = value.trim();
    if (!v || v.length > MAX_LEN) continue;
    // Social links must be web links; anything else (javascript:, data:) is dropped.
    if (key !== 'display_name' && !/^https?:\/\//i.test(v)) continue;
    out[key] = v;
  }
  return out;
}

module.exports = { publicProfileFields, PUBLIC_PROFILE_KEYS };
