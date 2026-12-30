/**
 * Product fixtures run several issuer processes from this checkout. Give each
 * process its own Next build directory while keeping the normal .next default.
 */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
};

export default nextConfig;
