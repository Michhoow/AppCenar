# Imagen de producción de AppCenar (Railway la detecta y la usa automáticamente)
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY . .
EXPOSE 8080
CMD ["node", "server.js"]
