FROM node:20-slim

# Instalamos FFmpeg y dependencias necesarias para Baileys y stickers
RUN apt-get update && apt-get install -y \
    ffmpeg \
    git \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm install --production

COPY . .

# Koyeb espera un puerto abierto para verificar que la app sigue viva
EXPOSE 8000

CMD ["node", "index.js"]
