FROM node:22-bookworm-slim AS build

RUN apt-get update \
    && apt-get install -y --no-install-recommends unzip python3 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /source
COPY Vamos_MVP_Fullstack_1.9.7_Revision_Sofia.zip /tmp/vamos.zip
RUN unzip -q /tmp/vamos.zip -d /tmp/vamos-source \
    && cp -a "/tmp/vamos-source/Vamos_MVP_Fullstack_1.9.7 (1)/." /source/ \
    && cp /source/backend/revision-sofia.html /source/admin/revision-sofia.html \
    && cp /source/backend/revision-sofia.js /source/admin/revision-sofia.js

COPY tool /security-tools
RUN python3 /security-tools/sofia-review/prepare.py /source \
    && python3 /security-tools/chat-expiry/apply.py /source \
    && python3 /security-tools/admin-users/apply.py /source \
    && python3 /security-tools/women-mode/apply.py /source \
    && python3 /security-tools/security-sofia/apply.py /source \
    && python3 /security-tools/security-pilot/apply.py /source \
    && python3 /security-tools/identity-consent/apply.py /source \
    && python3 /security-tools/security-sofia/verify_source.py /source

WORKDIR /source/backend
RUN npm ci
RUN printf '%s\n' '{"extends":"./tsconfig.json","compilerOptions":{"rootDir":"./src"},"include":["src/**/*.ts"],"exclude":["node_modules","dist","test","src/**/*.spec.ts"]}' > tsconfig.build.json \
    && npm run build \
    && test -f dist/main.js \
    && test -f dist/review-panel.js

FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production
WORKDIR /app

COPY --from=build /source/backend/package.json /source/backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /source/backend/dist ./dist
COPY --from=build /source/admin /admin

EXPOSE 3000
CMD ["node", "dist/main.js"]
