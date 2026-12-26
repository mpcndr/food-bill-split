FROM node:22-slim
WORKDIR /app
COPY package.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm install
COPY . .
# Files keep the permissions they had on the computer that sent them, some readable only by their owner.
# The server runs as "node", so everyone may read the code (there are no secrets in the image, see .dockerignore).
RUN chmod a+rx /app && chmod -R a+rX package.json shared server client
RUN npm run build
# Nothing is kept inside the container: data is in Postgres, and only /tmp is written to.
ENV PORT=3001 NODE_ENV=production DATA_DIR=/tmp/data OCR_CACHE_DIR=/tmp/ocr-cache
EXPOSE 3001
USER node
WORKDIR /app/server
# node itself is process 1, so it gets the stop signal and closes the database properly
CMD ["node", "--import", "tsx", "src/index.ts"]
