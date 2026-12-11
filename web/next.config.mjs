/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static HTML export: `next build` writes the site to ./out
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true }
};

export default nextConfig;
