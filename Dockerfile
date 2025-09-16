# ---- Estágio 1: Construção da Aplicação ----

# Usamos uma imagem oficial do Node.js baseada em Alpine Linux, que é leve e segura.
# Usar uma versão específica (ex: 20) é uma boa prática em vez de 'latest'.
FROM node:20-alpine AS builder

# Instala o FFmpeg, que é a dependência mais crítica da nossa aplicação.
# O '--no-cache' mantém a imagem pequena.
RUN apk add --no-cache ffmpeg

# Define o diretório de trabalho dentro do container.
WORKDIR /app

# Copia os arquivos de gerenciamento de pacotes PRIMEIRO.
# Isso aproveita o cache do Docker. Se esses arquivos não mudarem, o 'npm install' não será executado novamente.
COPY package*.json ./

# Instala as dependências da aplicação.
RUN npm install

# Copia o restante do código da nossa aplicação para o diretório de trabalho.
COPY . .

# ---- Estágio 2: Imagem Final (Opcional, mas boa prática para produção) ----
# Este estágio cria uma imagem final menor, apenas com o necessário para rodar.

FROM node:20-alpine

# Instala APENAS o FFmpeg, que é uma dependência de tempo de execução.
RUN apk add --no-cache ffmpeg

WORKDIR /app

# Copia as dependências instaladas do estágio de 'builder'.
COPY --from=builder /app/node_modules ./node_modules

# Copia o código da aplicação do estágio de 'builder'.
COPY --from=builder /app ./

# Expõe a porta 3000, que é a porta que nosso servidor Express escuta.
EXPOSE 3000

# Define o comando padrão para iniciar a aplicação quando o container for executado.
CMD ["node", "index.js"]