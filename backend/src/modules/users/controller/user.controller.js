// src/controllers/user.controller.js
const User = require('../models/user.model');
const Role = require('../../rbac/models/role.model');
const {
  hashPassword,
  comparePassword,
} = require('../../../common/utils/password.util');
const { db } = require('../../../config');
const { sql } = require('kysely'); // ← Critical fix for sql`NOW()`
const { isAdminUser, isStaffUser } = require('../../../common/middleware/require-admin');
const { ALL_PERMISSION_KEYS } = require('../../../common/permissions.catalog');
const { CURRENT_TERMS_VERSION, standingProblem } = require('../../../common/policy');
const UserStatsService = require('../services/userStats.service');

const { publicProfileFields } = require('../public-profile');
const CDNFileService = require('../../cdn/services/cdn-file.service');
const CDNFile = require('../../cdn/models/cdn-file.model');

const cdnService = new CDNFileService(CDNFile);
const AVATAR_KEY_PREFIX = process.env.S3_AVATAR_KEY_PREFIX || 'avatars';

class UserController {
  /**
   * GET /users/me
   */
  static async getUserByUsername(req, res) {
    try {
      const { username } = req.params;

      if (!username || typeof username !== 'string' || username.trim() === '') {
        return res.status(400).json({
          success: false,
          message: 'Valid username is required',
        });
      }

      const cleanUsername = username.trim().toLowerCase();

      const user = await req.db
        .selectFrom('users')
        .leftJoin('roles', 'users.role_id', 'roles.id')
        .select([
          'users.id',
          'users.username',
          'users.status',
          'users.profile',
          'users.avatar_url',
          'users.banner_url',
          'users.bio',
          'users.location',
          'users.website',
          'users.last_login_at',
          'users.created_at',
          'users.updated_at',

          'roles.id as role_id',
          'roles.name as role_name',
          'roles.hierarchy_level as role_hierarchy_level',
        ])
        // Exact, case-insensitive match. `ilike` treated '_' and '%' in usernames
        // as wildcards, so /u/qa_test_artist could resolve to a different user.
        .where(sql`lower(users.username)`, '=', cleanUsername)
        .where('users.status', '=', 'active')
        .where('users.deleted_at', 'is', null)
        .executeTakeFirst();

      if (!user) {
        return res.status(404).json({
          success: false,
          message: `User @${username} not found or profile is not available`,
        });
      }

      const isOwnProfile = !!req.user && req.user.id === user.id;

      // Visitors get public-only numbers (same rule as the gallery); the owner
      // sees totals including drafts and unreviewed entries.
      const [stats, wins] = await Promise.all([
        UserStatsService.getUserStats(user.id, { publicOnly: !isOwnProfile }),
        UserStatsService.getPublicWins(user.id),
      ]);

      const publicUser = {
        id: user.id,
        username: user.username,
        status: user.status,
        role: {
          id: user.role_id,
          name: user.role_name || 'Artist',
          hierarchy_level: user.role_hierarchy_level ?? 0,
        },
        // users.profile is a free-form JSON blob merged from client input
        // (PATCH /users/me spreads whatever is sent), so returning it whole
        // could publish anything stored there. Visitors get an allowlist.
        profile: isOwnProfile ? user.profile || {} : publicProfileFields(user.profile),
        avatar_url: user.avatar_url,
        banner_url: user.banner_url,
        bio: user.bio,
        location: user.location,
        website: user.website,
        created_at: user.created_at,
        updated_at: user.updated_at,

        stats,
        // Announced contest wins in public contests (artist profile "Wins").
        wins,
      };
      return res.status(200).json({
        success: true,
        user: publicUser,
      });
    } catch (error) {
      console.error('[getUserByUsername] Error:', {
        message: error.message,
        username: req.params.username,
        stack: error.stack,
      });

      return res.status(500).json({
        success: false,
        message: 'Failed to fetch user profile',
        error:
          process.env.NODE_ENV === 'development' ? error.message : undefined,
      });
    }
  }
  /**
   * GET /users/public-artists - usernames of active users with at least one
   * publicly visible artwork, for the sitemap. Thin profiles are left out on
   * purpose (and are noindexed by the page), so search engines only get
   * /artist/<username> pages that have real content.
   */
  static async listPublicArtists(req, res) {
    try {
      const limit = Math.min(5000, Math.max(1, parseInt(req.query.limit, 10) || 1000));
      const { applyPublicArtworkFilter } = require('../../artworks/artwork.visibility');
      const rows = await req.db
        .selectFrom('users')
        .select(['users.username', 'users.updated_at'])
        .where('users.status', '=', 'active')
        .where('users.deleted_at', 'is', null)
        .where('users.username', 'is not', null)
        .where(({ exists }) =>
          exists(
            applyPublicArtworkFilter(
              req.db
                .selectFrom('artworks')
                .select('artworks.id')
                .whereRef('artworks.creator_id', '=', 'users.id')
                .where('artworks.deleted_at', 'is', null)
            )
          )
        )
        .orderBy('users.updated_at', 'desc')
        .limit(limit)
        .execute();
      res.set('Cache-Control', 'public, max-age=3600');
      return res.json({ artists: rows });
    } catch (error) {
      console.error('[listPublicArtists] Error:', error.message);
      return res.status(500).json({ success: false, message: 'Failed to list artists' });
    }
  }

  // POST /users/me/consent  { termsVersion, ageConfirmed }   (GA-22)
  static async recordConsent(req, res) {
    try {
      const { termsVersion, ageConfirmed } = req.body || {};
      if (termsVersion !== CURRENT_TERMS_VERSION) {
        return res.status(400).json({
          error: 'Please accept the current version of the terms.',
          current_terms_version: CURRENT_TERMS_VERSION,
        });
      }
      if (ageConfirmed !== true) {
        return res.status(400).json({ error: 'You must confirm you are 18 or older.' });
      }
      await db
        .updateTable('users')
        .set({
          accepted_terms_version: CURRENT_TERMS_VERSION,
          accepted_terms_at: sql`NOW()`,
          age_confirmed_at: sql`coalesce(age_confirmed_at, NOW())`,
          updated_at: sql`NOW()`,
        })
        .where('id', '=', req.user.id)
        .execute();
      return res.json({ success: true, accepted_terms_version: CURRENT_TERMS_VERSION });
    } catch (error) {
      console.error('[recordConsent]', error);
      return res.status(500).json({ error: 'Failed to record consent' });
    }
  }

  static async getCurrentUser(req, res) {
    try {
      // 1. Ensure user is authenticated (from auth middleware)
      const userId = req.user?.id || req.user?.userId; // some JWT payloads use userId instead of id

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: 'Authentication required - no user context found',
        });
      }

      // 2. Safety check: database must be attached
      if (!req.db) {
        console.error(
          '[getCurrentUser] Database instance not attached to request'
        );
        return res.status(500).json({
          success: false,
          message: 'Server configuration error - database unavailable',
        });
      }

      // 3. Fetch user + role in a single efficient query
      const user = await req.db
        .selectFrom('users')
        .leftJoin('roles', 'users.role_id', 'roles.id')
        .select([
          'users.id',
          'users.username',
          'users.email',
          'users.email_verified',
          'users.accepted_terms_version',
          'users.age_confirmed_at',
          'users.status',
          'users.profile', // JSONB
          'users.avatar_url',
          'users.banner_url',
          'users.bio',
          'users.location',
          'users.website',
          'users.payout_method', // if you have this column
          'users.stripe_connect_id',
          'users.last_login_at',
          'users.created_at',
          'users.updated_at',
          'users.deleted_at', // if using soft deletes

          // Role fields
          'roles.id as role_id',
          'roles.name as role_name',
          'roles.hierarchy_level as role_hierarchy_level',
          // add more role fields if needed: permissions, description, etc.
        ])
        .where('users.id', '=', userId)
        // Optional: exclude soft-deleted users
        .where('users.deleted_at', 'is', null)
        .executeTakeFirst();

      // 4. Not found case
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User profile not found',
        });
      }

      // 5. Optional: Update last_login_at if you want to track it here
      // (some apps do this on every /me call, others only on login)
      /*
      await req.db
        .updateTable('users')
        .set({ last_login_at: sql`NOW()` })
        .where('id', '=', userId)
        .execute();
      */

      // 6. Format clean, frontend-friendly response
      // Match this shape with your TypeScript User interface
      const response = {
        success: true,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          // Prefer the live Firebase claim (set by authenticateToken).
          email_verified: req.user?.email_verified ?? user.email_verified,
          accepted_terms_version: user.accepted_terms_version ?? null,
          age_confirmed: Boolean(user.age_confirmed_at),
          current_terms_version: CURRENT_TERMS_VERSION,
          standing: standingProblem({
            ...user,
            email_verified: req.user?.email_verified ?? user.email_verified,
          })?.code ?? 'ok',
          status: user.status,
          role_id: user.role_id,
          role: {
            id: user.role_id,
            name: user.role_name || 'unknown',
            hierarchy_level: user.role_hierarchy_level ?? 0,
          },
          // Effective permissions (admin tier = every catalog key), so the
          // workspace can show/hide apps and actions per role.
          permissions: isAdminUser(req.user)
            ? Object.fromEntries(ALL_PERMISSION_KEYS.map((k) => [k, true]))
            : req.user?.permissions || {},
          is_admin: isAdminUser(req.user),
          is_staff: isStaffUser(req.user),
          profile: user.profile || {},
          avatar_url: user.avatar_url,
          banner_url: user.banner_url,
          bio: user.bio,
          location: user.location,
          website: user.website,
          payout_method: user.payout_method || null,
          stripe_connect_id: user.stripe_connect_id || null,
          last_login_at: user.last_login_at,
          created_at: user.created_at,
          updated_at: user.updated_at,
          deleted_at: user.deleted_at || null,
        },
      };

      return res.status(200).json(response);
    } catch (error) {
      console.error('[getCurrentUser] Error:', {
        message: error.message,
        stack: error.stack,
        userId: req.user?.id,
      });

      return res.status(500).json({
        success: false,
        message: 'Failed to fetch user profile',
        error:
          process.env.NODE_ENV === 'development' ? error.message : undefined,
      });
    }
  }

  /**
   * PATCH /users/me
   */
  static async updateProfile(req, res) {
    try {
      const userId = req.user.id;
      const { bio, location, website, profile } = req.body;

      const updateData = {};

      if (bio !== undefined) updateData.bio = bio;
      if (location !== undefined) updateData.location = location;
      if (website !== undefined) updateData.website = website;

      if (profile && typeof profile === 'object') {
        const currentUser = await User.findById(userId);
        updateData.profile = { ...currentUser.profile, ...profile };
      }

      if (Object.keys(updateData).length === 0) {
        return res.status(400).json({ error: 'No valid fields to update' });
      }

      const updated =
        (await User.update?.(userId, {
          ...updateData,
          updated_at: sql`NOW()`,
        })) ||
        (await db
          .updateTable('users')
          .set({ ...updateData, updated_at: sql`NOW()` })
          .where('id', '=', userId)
          .returning(['bio', 'location', 'website', 'profile'])
          .executeTakeFirst());

      res.json({
        message: 'Profile updated successfully',
        user: {
          bio: updated.bio,
          location: updated.location,
          website: updated.website,
          profile: updated.profile,
        },
      });
    } catch (error) {
      console.error('Update profile error:', error);
      res.status(500).json({ error: 'Failed to update profile' });
    }
  }

  /**
   * PATCH /users/me/password
   */
  static async changePassword(req, res) {
    try {
      const { currentPassword, newPassword } = req.body;

      if (!currentPassword || !newPassword) {
        return res
          .status(400)
          .json({ error: 'Current and new password required' });
      }

      if (newPassword.length < 8) {
        return res
          .status(400)
          .json({ error: 'New password must be at least 8 characters' });
      }

      const user = await User.findById(req.user.id);
      if (!user?.password_hash) {
        return res
          .status(400)
          .json({ error: 'No password set (social login?)' });
      }

      const isMatch = await comparePassword(
        currentPassword,
        user.password_hash
      );
      if (!isMatch) {
        return res.status(401).json({ error: 'Current password incorrect' });
      }

      const newHash = await hashPassword(newPassword);

      await db
        .updateTable('users')
        .set({
          password_hash: newHash,
          updated_at: sql`NOW()`,
        })
        .where('id', '=', req.user.id)
        .execute();

      res.json({ message: 'Password changed successfully' });
    } catch (error) {
      console.error('Change password error:', error);
      res.status(500).json({ error: 'Failed to change password' });
    }
  }

  /**
   * POST /users/me/avatar
   */
  static async uploadAvatar(req, res) {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }

      const userId = req.user.id;

      // Captured before the swap so the replaced object can be cleaned up after.
      const previous = await User.findById(userId);

      const cdnFile = await cdnService.createFileRecord(
        req.file,
        userId,
        AVATAR_KEY_PREFIX
      );

      await db
        .updateTable('users')
        .set({
          avatar_url: cdnFile.url,
          updated_at: sql`NOW()`,
        })
        .where('id', '=', userId)
        .execute();

      await UserController.deleteAvatarFile(previous?.avatar_url);

      res.json({ message: 'Avatar updated', avatar_url: cdnFile.url });
    } catch (error) {
      console.error('Avatar upload error:', error);
      res.status(500).json({ error: 'Failed to upload avatar' });
    }
  }

  /**
   * Removes the CDN file backing an avatar URL, if one is on record.
   * Best-effort: a missing record must not fail the surrounding request.
   */
  static async deleteAvatarFile(avatarUrl) {
    if (!avatarUrl) return;

    try {
      const storedName = avatarUrl.split('/').pop();
      const record = await CDNFile.findByStoredName(storedName);
      if (record) await cdnService.deleteFile(record.id);
    } catch (error) {
      console.warn('Failed to delete avatar file:', error.message);
    }
  }

  /**
   * DELETE /users/me/avatar
   */
  static async removeAvatar(req, res) {
    try {
      const user = await User.findById(req.user.id);
      if (!user?.avatar_url) {
        return res.status(400).json({ error: 'No avatar to remove' });
      }

      await db
        .updateTable('users')
        .set({
          avatar_url: null,
          updated_at: sql`NOW()`,
        })
        .where('id', '=', req.user.id)
        .execute();

      await UserController.deleteAvatarFile(user.avatar_url);

      res.json({ message: 'Avatar removed' });
    } catch (error) {
      console.error('Remove avatar error:', error);
      res.status(500).json({ error: 'Failed to remove avatar' });
    }
  }

  /**
   * GET /users
   * Admin only: List all users with search, filter, pagination
   */
  static async getAllUsers(req, res) {
    try {
      // Admin check
      // const adminRole = await Role.findByName('admin');
      // if (!adminRole || req.user.role_id !== adminRole.id) {
      //   return res.status(403).json({ error: 'Access denied. Admin privileges required.' });
      // }

      const page = Math.max(1, parseInt(req.query.page) || 1);
      const limit = Math.min(Math.max(1, parseInt(req.query.limit) || 20), 100);
      const offset = (page - 1) * limit;
      const rawSearch = req.query.search?.trim();
      // Escape LIKE metacharacters, otherwise a lone "%" or "_" matches every
      // user in the table. Backslash is ILIKE's default escape character.
      const search = rawSearch
        ? rawSearch.replace(/[\\%_]/g, '\\$&')
        : rawSearch;
      const statusFilter = req.query.status;
      const sort = req.query.sort || 'created_at';
      const order = req.query.order?.toUpperCase() === 'ASC' ? 'asc' : 'desc';

      const allowedSortFields = [
        'created_at',
        'username',
        'email',
        'last_login_at',
        'status',
      ];
      const sortField = allowedSortFields.includes(sort) ? sort : 'created_at';

      // Base query
      let query = db
        .selectFrom('users as u')
        .leftJoin('roles as r', 'u.role_id', 'r.id')
        .select([
          'u.id',
          'u.username',
          'u.email',
          'u.email_verified',
          'u.status',
          'u.bio',
          'u.location',
          'u.website',
          'u.avatar_url',
          'u.banner_url',
          'u.last_login_at',
          'u.created_at',
          'u.updated_at',
          'r.name as role_name',
          'r.hierarchy_level as role_hierarchy_level',
          'u.profile',
        ]);

      // The count query below already excludes soft-deleted users. Without the
      // same filter here the list returned deleted accounts and disagreed with
      // its own pagination total, and they showed up as assignable judges.
      query = query.where('u.deleted_at', 'is', null);

      if (search) {
        query = query.where((eb) =>
          eb.or([
            eb('u.username', 'ilike', `%${search}%`),
            eb('u.email', 'ilike', `%${search}%`),
            eb('u.bio', 'ilike', `%${search}%`),
          ])
        );
      }

      if (statusFilter) {
        query = query.where('u.status', '=', statusFilter);
      }

      // Accurate count (no join duplication)
      let countQuery = db.selectFrom('users').where('deleted_at', 'is', null);
      if (search) {
        countQuery = countQuery.where((eb) =>
          eb.or([
            eb('username', 'ilike', `%${search}%`),
            eb('email', 'ilike', `%${search}%`),
            eb('bio', 'ilike', `%${search}%`),
          ])
        );
      }
      if (statusFilter) {
        countQuery = countQuery.where('status', '=', statusFilter);
      }

      const { total } = await countQuery
        .select(db.fn.count('id').as('total'))
        .executeTakeFirst();
      const totalUsers = parseInt(total || 0);
      const totalPages = Math.ceil(totalUsers / limit);

      // Final list
      const usersResult = await query
        .orderBy(`u.${sortField}`, order)
        .limit(limit)
        .offset(offset)
        .execute();

      const users = usersResult.map((user) => ({
        id: user.id,
        username: user.username,
        email: user.email,
        email_verified: user.email_verified,
        status: user.status,
        bio: user.bio || null,
        location: user.location || null,
        website: user.website || null,
        avatar_url: user.avatar_url || null,
        banner_url: user.banner_url || null,
        last_login_at: user.last_login_at,
        created_at: user.created_at,
        updated_at: user.updated_at,
        role: {
          name: user.role_name || 'unknown',
          hierarchy_level: user.role_hierarchy_level ?? 0,
        },
        profile: user.profile || {},
      }));

      res.json({
        users,
        pagination: {
          page,
          limit,
          total: totalUsers,
          total_pages: totalPages,
          has_next: page < totalPages,
          has_prev: page > 1,
        },
      });
    } catch (error) {
      console.error('Get all users error:', error);
      res.status(500).json({ error: 'Failed to fetch users' });
    }
  }

  /**
   * GET /users/:id
   *
   */
  static async getUserById(req, res) {
    try {
      const user = await User.findById(req.params.id);
      if (!user) {
        return res.status(404).json({ error: 'User not found' });
      }

      const role = await Role.findById(user.role_id);

      // Any signed-in user can call this, so the email is only returned to the
      // user themselves or an admin (it used to go to everyone).
      const canSeeEmail = req.user?.id === user.id || isAdminUser(req.user);

      res.json({
        id: user.id,
        username: user.username,
        ...(canSeeEmail ? { email: user.email, email_verified: user.email_verified } : {}),
        status: user.status,
        role: {
          id: user.role_id,
          name: role?.name || 'unknown',
          hierarchy_level: role?.hierarchy_level || 0,
        },
        profile: user.profile || {},
        avatar_url: user.avatar_url,
        banner_url: user.banner_url,
        bio: user.bio,
        location: user.location,
        website: user.website,
        last_login_at: user.last_login_at,
        created_at: user.created_at,
        updated_at: user.updated_at,
      });
    } catch (error) {
      console.error('Get user by ID error:', error);
      res.status(500).json({ error: 'Failed to fetch user' });
    }
  }

  /**
   * PATCH /users/:id/status
   * Admin only: Update user status (active, suspended, deactivated)
   */
  static async updateUserStatus(req, res) {
    try {
      // Admin gate is enforced by requireAdmin on the route. The previous
      // in-handler check read req.user.role_id, which authenticateToken
      // deletes, so it rejected every caller (including real admins).
      const { status } = req.body;
      const allowedStatuses = [
        'active',
        'suspended',
        'deactivated',
        'pending_verification',
      ];
      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({ error: 'Invalid status' });
      }

      const updated = await db
        .updateTable('users')
        .set({
          status,
          updated_at: sql`NOW()`,
        })
        .where('id', '=', req.params.id)
        .where('deleted_at', 'is', null)
        .returning(['id', 'username', 'status'])
        .executeTakeFirst();

      if (!updated) {
        return res.status(404).json({ error: 'User not found' });
      }

      res.json({
        message: 'User status updated',
        user: {
          id: updated.id,
          username: updated.username,
          status: updated.status,
        },
      });
    } catch (error) {
      console.error('Update user status error:', error);
      res.status(500).json({ error: 'Failed to update user status' });
    }
  }

  /**
   * GET /users/by-role/:roleName
   * Returns paginated list of users by role name (e.g., 'artist', 'brand_manager', 'admin')
   * Note: We use role.name since there is no slug column in roles table
   */
  static async getAllUsersByRoleSlug(req, res) {
    try {
      let { roleSlug } = req.params; // We still call it roleSlug in URL for consistency
      if (!roleSlug || typeof roleSlug !== 'string') {
        return res.status(400).json({
          success: false,
          message: 'Role name is required',
        });
      }

      const cleanRoleName = roleSlug.trim(); // Keep original case for role.name comparison

      const page = Math.max(1, parseInt(req.query.page) || 1);
      const limit = Math.min(Math.max(1, parseInt(req.query.limit) || 20), 100);
      const offset = (page - 1) * limit;
      const rawSearch = req.query.search?.trim();
      // Escape LIKE metacharacters, otherwise a lone "%" or "_" matches every
      // user in the table. Backslash is ILIKE's default escape character.
      const search = rawSearch
        ? rawSearch.replace(/[\\%_]/g, '\\$&')
        : rawSearch;
      let statusFilter = req.query.status;

      // Public callers may only browse active artists, and never see emails.
      const isAdmin = isAdminUser(req.user);
      if (!isAdmin) {
        if (!['ARTIST'].includes(cleanRoleName.toUpperCase())) {
          return res.status(403).json({ success: false, message: 'Not allowed' });
        }
        statusFilter = 'active';
      }

      // Base query with role join
      let query = req.db
        .selectFrom('users as u')
        .innerJoin('roles as r', 'u.role_id', 'r.id')
        .select([
          'u.id',
          'u.username',
          'u.email',
          'u.email_verified',
          'u.status',
          'u.avatar_url',
          'u.banner_url',
          'u.bio',
          'u.location',
          'u.website',
          'u.created_at',
          'u.updated_at',
          'r.id as role_id',
          'r.name as role_name',
          'r.hierarchy_level',
        ])
        .where(sql`upper(r.name)`, '=', cleanRoleName.toUpperCase())
        .where('u.deleted_at', 'is', null);

      // Optional search
      if (search) {
        query = query.where((eb) =>
          eb.or([
            eb('u.username', 'ilike', `%${search}%`),
            ...(isAdmin ? [eb('u.email', 'ilike', `%${search}%`)] : []),
            eb('u.bio', 'ilike', `%${search}%`),
          ])
        );
      }

      // Optional status filter
      if (statusFilter) {
        query = query.where('u.status', '=', statusFilter);
      }

      // Count query for pagination
      let countQuery = req.db
        .selectFrom('users as u')
        .innerJoin('roles as r', 'u.role_id', 'r.id')
        .select(req.db.fn.count('u.id').as('total'))
        .where(sql`upper(r.name)`, '=', cleanRoleName.toUpperCase())
        .where('u.deleted_at', 'is', null);

      if (search) {
        // Must match the list query's predicate exactly, bio included, or the
        // total disagrees with the rows actually returned.
        countQuery = countQuery.where((eb) =>
          eb.or([
            eb('u.username', 'ilike', `%${search}%`),
            ...(isAdmin ? [eb('u.email', 'ilike', `%${search}%`)] : []),
            eb('u.bio', 'ilike', `%${search}%`),
          ])
        );
      }

      if (statusFilter) {
        countQuery = countQuery.where('u.status', '=', statusFilter);
      }

      const [{ total }] = await countQuery.execute();
      const totalUsers = parseInt(total || 0);
      const totalPages = Math.ceil(totalUsers / limit);

      // Execute main query
      const usersResult = await query
        .orderBy('u.created_at', 'desc')
        .limit(limit)
        .offset(offset)
        .execute();

      const users = usersResult.map((user) => ({
        id: user.id,
        username: user.username,
        ...(isAdmin ? { email: user.email, email_verified: user.email_verified } : {}),
        status: user.status,
        avatar_url: user.avatar_url,
        banner_url: user.banner_url,
        bio: user.bio || null,
        location: user.location || null,
        website: user.website || null,
        created_at: user.created_at,
        updated_at: user.updated_at,
        role: {
          id: user.role_id,
          name: user.role_name,
          hierarchy_level: user.hierarchy_level ?? 0,
        },
      }));

      return res.status(200).json({
        success: true,
        users,
        pagination: {
          page,
          limit,
          total: totalUsers,
          total_pages: totalPages,
          has_next: page < totalPages,
          has_prev: page > 1,
        },
      });
    } catch (error) {
      console.error('[getAllUsersByRoleSlug] Error:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to fetch users by role',
        error:
          process.env.NODE_ENV === 'development' ? error.message : undefined,
      });
    }
  }
  /**
   * GET /users/me/brands
   * Returns all brands where the authenticated user is the brand manager
   */
  static async getMyBrands(req, res) {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: 'Authentication required',
        });
      }

      // Check if user is assigned as a brand manager, or directly owns a brand
      const managerRows = await req.db
        .selectFrom('brand_managers')
        .select(['brand_id', 'role'])
        .where('user_id', '=', userId)
        .execute();

      const ownedRows = await req.db
        .selectFrom('brands')
        .select(['id as brand_id'])
        .where('user_id', '=', userId)
        .where('deleted_at', 'is', null)
        .execute();

      const brandIds = [
        ...new Set([
          ...managerRows.map((m) => m.brand_id),
          ...ownedRows.map((b) => b.brand_id),
        ]),
      ];

      if (brandIds.length === 0) {
        return res.status(403).json({
          success: false,
          message: 'You are not managing any brands',
        });
      }

      // Fetch the brands this user manages
      const brands = await req.db
        .selectFrom('brands')
        .select([
          'id',
          'name',
          'slug',
          'description',
          'logo_url',
          'banner_url',
          'created_at',
          'updated_at',
          'status',
        ])
        .where('id', 'in', brandIds)
        .where('deleted_at', 'is', null)
        .execute();

      return res.status(200).json({
        success: true,
        brands,
      });
    } catch (err) {
      console.error('[getMyBrands] Error:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to fetch brands for this manager',
      });
    }
  }
  static async createUser(req, res) {
    try {
      const {
        username,
        email,
        password,
        role,
        bio,
        location,
        website,
        avatar_url,
        banner_url,
        profile,
      } = req.body;

      if (!username || !email || !password) {
        return res.status(400).json({ error: 'Missing required fields' });
      }

      // users.role_id is NOT NULL, so omitting the role produced a 23502 and a
      // bare 500 rather than telling the caller what was missing.
      if (!role) {
        return res.status(400).json({ error: 'role is required' });
      }

      const roleRow = await db
        .selectFrom('roles')
        .select(['id'])
        .where('name', '=', role)
        .executeTakeFirst();

      if (!roleRow) {
        return res.status(400).json({ error: `Unknown role: "${role}"` });
      }
      const role_id = roleRow.id;

      const password_hash = await hashPassword(password);

      const newUser = await db
        .insertInto('users')
        .values({
          username,
          email,
          password_hash,
          role_id,
          bio: bio || null,
          location: location || null,
          website: website || null,
          avatar_url: avatar_url || null,
          banner_url: banner_url || null,
          profile: profile || {},
          status: 'active',
          created_at: sql`NOW()`,
          updated_at: sql`NOW()`,
        })
        .returning(['id', 'username', 'email'])
        .executeTakeFirst();

      return res.status(201).json({
        success: true,
        user: newUser,
      });
    } catch (error) {
      // 23505 = unique violation. The caller is almost always trying to create
      // someone who already has an account, so return the existing user rather
      // than a bare failure: the judge flow uses this to assign them instead.
      if (error?.code === '23505') {
        // req.body rather than the destructured names: those are scoped to the
        // try block above and are not visible here.
        const field =
          error.constraint === 'users_username_key' ? 'username' : 'email';

        // Only an email collision identifies the same person. A username
        // collision is a name clash with an unrelated account, so returning
        // that account would invite the caller to act on a stranger. Ask for a
        // different username instead, and disclose nothing about them.
        if (field === 'username') {
          return res.status(409).json({
            error: 'That username is already taken. Choose a different one.',
            field,
            existing_user: null,
          });
        }

        const existing = await db
          .selectFrom('users')
          .select(['id', 'username', 'email'])
          .where('email', '=', req.body?.email)
          .where('deleted_at', 'is', null)
          .executeTakeFirst();

        return res.status(409).json({
          error: 'A user with this email already exists',
          field,
          existing_user: existing || null,
        });
      }

      console.error('[createUser] Error:', error);
      return res.status(500).json({ error: 'Failed to create user' });
    }
  }
  /**
   * PATCH /users/:id
   * Admin: Update full user profile (status, role, bio, etc.)
   */
  static async updateUser(req, res) {
    try {
      const { id } = req.params;

      const {
        username,
        email,
        status,
        role_id,
        bio,
        location,
        website,
        profile,
        avatar_url,
        banner_url,
      } = req.body;

      // Optional: admin guard (uncomment if needed)
      // const adminRole = await Role.findByName('admin');
      // if (!adminRole || req.user.role_id !== adminRole.id) {
      //   return res.status(403).json({ error: 'Access denied' });
      // }

      // Validate user exists
      const existingUser = await db
        .selectFrom('users')
        .select(['id', 'profile'])
        .where('id', '=', id)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();

      if (!existingUser) {
        return res.status(404).json({ error: 'User not found' });
      }

      // Build update payload safely
      const updateData = {};

      if (username !== undefined) updateData.username = username;
      if (email !== undefined) updateData.email = email;
      if (status !== undefined) updateData.status = status;
      if (role_id !== undefined) updateData.role_id = role_id;
      if (bio !== undefined) updateData.bio = bio;
      if (location !== undefined) updateData.location = location;
      if (website !== undefined) updateData.website = website;
      if (avatar_url !== undefined) updateData.avatar_url = avatar_url;
      if (banner_url !== undefined) updateData.banner_url = banner_url;

      // Merge profile JSON safely
      if (profile && typeof profile === 'object') {
        updateData.profile = {
          ...(existingUser.profile || {}),
          ...profile,
        };
      }

      if (Object.keys(updateData).length === 0) {
        return res.status(400).json({ error: 'No valid fields to update' });
      }

      updateData.updated_at = sql`NOW()`;

      const updated = await db
        .updateTable('users')
        .set(updateData)
        .where('id', '=', id)
        .where('deleted_at', 'is', null)
        .returning([
          'id',
          'username',
          'email',
          'status',
          'role_id',
          'bio',
          'location',
          'website',
          'avatar_url',
          'banner_url',
          'profile',
          'updated_at',
        ])
        .executeTakeFirst();

      return res.json({
        success: true,
        message: 'User updated successfully',
        user: updated,
      });
    } catch (error) {
      console.error('[updateUser] Error:', error);
      return res.status(500).json({
        success: false,
        error: 'Failed to update user',
      });
    }
  }
  static async deleteUser(req, res) {
    try {
      const { id } = req.params;

      const deleted = await db
        .updateTable('users')
        .set({
          deleted_at: sql`NOW()`, // soft delete
        })
        .where('id', '=', id)
        .where('deleted_at', 'is', null)
        .returning(['id', 'username'])
        .executeTakeFirst();

      if (!deleted) {
        return res.status(404).json({ error: 'User not found' });
      }

      return res.json({
        message: 'User deleted successfully',
        user: deleted,
      });
    } catch (error) {
      console.error('[deleteUser] Error:', error);
      return res.status(500).json({ error: 'Failed to delete user' });
    }
  }
}

module.exports = UserController;
