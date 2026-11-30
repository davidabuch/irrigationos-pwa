FROM node:22-alpine
WORKDIR /app
COPY server.mjs ha.mjs auth.mjs commissioning.mjs addon.mjs ./
COPY public ./public
EXPOSE 8102
CMD ["node","addon.mjs"]
