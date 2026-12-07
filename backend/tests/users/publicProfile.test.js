// Unit test for the public profile allowlist (no database needed).
// GET /users/by-username/:username used to return users.profile whole to any
// visitor; it now returns only these keys, and only safe values.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { publicProfileFields } = require('../../src/modules/users/public-profile');

describe('publicProfileFields', () => {
  it('keeps display name and http(s) social links', () => {
    assert.deepEqual(
      publicProfileFields({
        display_name: '  Dhruv  ',
        instagram: 'https://instagram.com/dhruv',
        twitter: 'http://x.com/dhruv',
      }),
      { display_name: 'Dhruv', instagram: 'https://instagram.com/dhruv', twitter: 'http://x.com/dhruv' }
    );
  });

  it('drops keys that are not on the allowlist', () => {
    assert.deepEqual(
      publicProfileFields({ email: 'a@b.com', phone: '123', full_name: 'Private Person', notes: 'x' }),
      {}
    );
  });

  it('drops non-web links, empty and oversized values', () => {
    assert.deepEqual(
      publicProfileFields({
        instagram: 'javascript:alert(1)',
        twitter: '   ',
        linkedin: `https://example.com/${'a'.repeat(400)}`,
        youtube: 42,
      }),
      {}
    );
  });

  it('survives junk input', () => {
    assert.deepEqual(publicProfileFields(null), {});
    assert.deepEqual(publicProfileFields('nope'), {});
    assert.deepEqual(publicProfileFields(['a']), {});
  });
});
