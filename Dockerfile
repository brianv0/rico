# Rico, packaged to run locally:  docker build -t rico .  &&  docker run --rm -p 127.0.0.1:4317:4317 -e GITHUB_TOKEN rico
# (or `docker compose up`). Publish the port on loopback only: the server acts with the token it is given.
FROM node:22-slim

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4317

WORKDIR /app

# Dependencies first, so editing the app does not reinstall them. devDependencies (wrangler, playwright) are
# not needed to serve; the optional diagram renderers (D2, Mermaid, Graphviz) are kept.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY server.js ./
COPY src ./src
COPY public ./public

USER node
EXPOSE 4317

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://localhost:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"

CMD ["node", "server.js"]
