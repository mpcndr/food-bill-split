FROM node:22-slim
WORKDIR /app
COPY package.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm install
COPY . .
RUN npm run build
ENV PORT=3001 NODE_ENV=production
EXPOSE 3001
CMD ["npm", "start"]
