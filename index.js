const express = require('express');
const multer = require('multer');
const ffmpeg = require('fluent-ffmpeg');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const ffmpegStatic = require('ffmpeg-static');

// Configuração do servidor HTTP e Socket.IO
const http = require('http');
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Define o caminho do FFmpeg através de uma variável de ambiente
process.env.FFMPEG_PATH = ffmpegStatic;

const port = 3000;
const uploadDir = path.join(__dirname, 'uploads');
const convertedDir = path.join(__dirname, 'converted');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);
if (!fs.existsSync(convertedDir)) fs.mkdirSync(convertedDir);

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const sessionId = uuidv4();
        req.sessionId = sessionId;
        const sessionUploadDir = path.join(uploadDir, sessionId);
        const sessionConvertedDir = path.join(convertedDir, sessionId);
        fs.mkdirSync(sessionUploadDir, { recursive: true });
        fs.mkdirSync(sessionConvertedDir, { recursive: true });
        cb(null, sessionUploadDir);
    },
    filename: (req, file, cb) => {
        cb(null, file.originalname);
    }
});
const upload = multer({ storage: storage });

app.use(express.static(path.join(__dirname, 'public')));
app.use('/converted', express.static(convertedDir));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

io.on('connection', (socket) => {
  console.log('Um usuário se conectou com o ID:', socket.id);
});

app.post('/convert', upload.single('media'), (req, res) => {
    if (!req.file || !req.sessionId) {
        return res.status(400).json({ message: 'Falha no upload ou ID de sessão ausente.' });
    }
    
    const { socketId, mode, format } = req.body;

    if (!socketId || !mode || !format) {
        return res.status(400).json({ message: 'Dados da requisição incompletos (socketId, mode, format).' });
    }

    const sessionId = req.sessionId;
    const inputPath = req.file.path;
    const originalFileName = req.file.originalname;
    const fileNameWithoutExt = path.parse(originalFileName).name;
    const outputExtension = format === 'alac' ? 'm4a' : (format === 'pcm_s16le' ? 'wav' : format);
    const outputFileName = `${fileNameWithoutExt}_converted.${outputExtension}`;
    const outputPath = path.join(convertedDir, sessionId, outputFileName);
    
    res.status(200).json({ message: "Conversão iniciada..." });

    const ffmpegCommand = ffmpeg(inputPath);

    if (mode === 'video') {
        ffmpegCommand
            .toFormat(format)
            .outputOptions('-preset veryfast');
    } else { // mode === 'audio'
        let audioOptions = [];
        // ALAC precisa de um codec específico dentro do container m4a
        if (format === 'alac') {
            audioOptions.push('-acodec alac');
        }
        
        ffmpegCommand
            .noVideo() // Remove o stream de vídeo
            .outputOptions(audioOptions)
            .toFormat(outputExtension);
    }

    ffmpegCommand
        .on('progress', (progress) => {
            const percent = progress.percent ? progress.percent.toFixed(2) : 0;
            console.log(`[Sessão ${sessionId}] Progresso: ${percent}%`);
            io.to(socketId).emit('conversion_progress', { percent: percent });
        })
        .on('end', () => {
            console.log(`[Sessão ${sessionId}] Conversão finalizada com sucesso.`);
            const fileUrl = `/converted/${sessionId}/${outputFileName}`;
            io.to(socketId).emit('conversion_success', { 
                fileUrl: fileUrl, 
                convertedName: outputFileName 
            });
            setTimeout(() => cleanup(sessionId), 60 * 5 * 1000);
        })
        .on('error', (err) => {
            console.error(`[Sessão ${sessionId}] Erro na conversão:`, err.message);
            io.to(socketId).emit('conversion_error', { 
                message: 'Erro ao converter o arquivo: ' + err.message 
            });
            cleanup(sessionId);
        })
        .save(outputPath);
});

function cleanup(sessionId) {
    console.log(`[Sessão ${sessionId}] Iniciando limpeza dos diretórios...`);
    const sessionUploadDir = path.join(uploadDir, sessionId);
    const sessionConvertedDir = path.join(convertedDir, sessionId);
    fs.rm(sessionUploadDir, { recursive: true, force: true }, (err) => { if (err) console.error(`Erro ao limpar upload:`, err); });
    fs.rm(sessionConvertedDir, { recursive: true, force: true }, (err) => { if (err) console.error(`Erro ao limpar converted:`, err); });
}

server.listen(port, () => {
    console.log(`Servidor rodando em http://localhost:${port}`);
});