// Shared user serializers so every module returns the same shapes.

// Full profile for the logged-in user: never includes passwordHash.
export function toSafeUser(user) {
  if (!user) return null;
  return {
    id: String(user._id),
    name: user.name,
    username: user.username,
    email: user.email,
    authProvider: user.authProvider,
    photoURL: user.photoURL ?? null,
    phone: user.phone ?? null,
    bio: user.bio ?? null,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

// Public instructor card: no email, phone, role or status.
export function toPublicUser(user) {
  if (!user) return null;
  return {
    id: String(user._id),
    name: user.name,
    username: user.username,
    photoURL: user.photoURL ?? null,
    bio: user.bio ?? null,
  };
}
