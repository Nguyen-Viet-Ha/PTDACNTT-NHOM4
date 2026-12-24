FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY database/ ./database/
COPY src/ ./src/
COPY tests/ ./tests/

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["npm", "start"]
