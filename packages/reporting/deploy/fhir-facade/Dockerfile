FROM node:22-alpine AS build
WORKDIR /app
COPY package.json ./
RUN npm install
COPY tsconfig.json ./
COPY src ./src
# Bundle deps into one ESM file for a slim runtime image.
RUN npx esbuild src/server.ts --bundle --platform=node --format=esm --outfile=dist/server.js \
  --banner:js="import { createRequire } from 'module';const require=createRequire(import.meta.url);"

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
COPY --from=build /app/dist/server.js ./server.js
EXPOSE 8080
CMD ["node", "server.js"]
