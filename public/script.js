document.addEventListener('DOMContentLoaded', () => {
    const socket = io();

    // Referências ao DOM
    const videoModeBtn = document.getElementById('video-mode-btn');
    const audioModeBtn = document.getElementById('audio-mode-btn');
    const mainTitle = document.getElementById('main-title');
    const mainSubtitle = document.getElementById('main-subtitle');
    const fileInput = document.getElementById('file-input');
    const dropText = document.getElementById('drop-text').querySelector('strong');
    const dropArea = document.getElementById('upload-form');
    const dropAreaContent = document.querySelector('.drop-area-content');
    const fileInfoDiv = document.getElementById('file-info');
    const videoOptions = document.getElementById('video-options');
    const audioOptions = document.getElementById('audio-options');
    const convertButtons = document.querySelectorAll('.convert-button');
    const selectFileButton = document.getElementById('select-file-button');
    const statusDiv = document.getElementById('status');
    const progressContainer = document.getElementById('progress-container');
    const progressBarFill = document.getElementById('progress-bar-fill');
    const progressBarText = document.getElementById('progress-bar-text');
    const downloadContainer = document.getElementById('download-container');
    const downloadButton = document.getElementById('download-button');
    const downloadFilename = document.getElementById('download-filename');

    let uploadedFile = null;
    let socketId = null;
    let currentMode = 'video';

    socket.on('connect', () => {
        console.log('Conectado ao servidor com o ID:', socket.id);
        socketId = socket.id;
    });

    // --- Lógica de UI ---
    videoModeBtn.addEventListener('click', () => switchMode('video'));
    audioModeBtn.addEventListener('click', () => switchMode('audio'));
    selectFileButton.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => handleFiles(e.target.files));
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eName => dropArea.addEventListener(eName, preventDefaults));
    ['dragenter', 'dragover'].forEach(eName => dropArea.addEventListener(eName, () => dropArea.classList.add('highlight')));
    ['dragleave', 'drop'].forEach(eName => dropArea.addEventListener(eName, () => dropArea.classList.remove('highlight')));
    dropArea.addEventListener('drop', (e) => handleFiles(e.dataTransfer.files));
    
    function preventDefaults(e) { e.preventDefault(); e.stopPropagation(); }

    function switchMode(newMode) {
        currentMode = newMode;
        videoModeBtn.classList.toggle('active', newMode === 'video');
        audioModeBtn.classList.toggle('active', newMode === 'audio');

        if (newMode === 'video') {
            mainTitle.textContent = 'Conversor de Vídeo Online';
            mainSubtitle.textContent = 'Converta seus arquivos de vídeo para MP4, WebM, MOV e mais.';
            dropText.textContent = 'Arraste e solte o vídeo';
            fileInput.accept = 'video/*';
        } else {
            mainTitle.textContent = 'Conversor de Áudio Online';
            mainSubtitle.textContent = 'Extraia e converta áudio de arquivos para MP3, FLAC, WAV e mais.';
            dropText.textContent = 'Arraste e solte áudio ou vídeo';
            fileInput.accept = 'audio/*,video/*';
        }
        resetForm(); // Reseta o formulário ao trocar de modo
    }

    function handleFiles(files) {
        if (files.length > 0) {
            uploadedFile = files[0];
            displayFileInfo(uploadedFile);
        }
    }
    
    // Esta função agora prepara a UI para uma nova conversão, limpando resultados antigos
    function displayFileInfo(file) {
        // Limpa resultados da conversão anterior
        statusDiv.textContent = '';
        statusDiv.className = 'status';
        downloadContainer.style.display = 'none';
        progressContainer.style.display = 'none';
        
        // Exibe as informações do novo arquivo
        dropAreaContent.style.display = 'none';
        fileInfoDiv.style.display = 'block';
        fileInfoDiv.innerHTML = `Arquivo: <strong>${file.name}</strong> <br> <small>(${(file.size / (1024 * 1024)).toFixed(2)} MB)</small>`;
        
        videoOptions.style.display = (currentMode === 'video' ? 'flex' : 'none');
        audioOptions.style.display = (currentMode === 'audio' ? 'flex' : 'none');
        convertButtons.forEach(btn => btn.disabled = false);
    }
    
    // Esta função apenas reseta a seleção de arquivo, sem mexer nos resultados
    function resetForm() {
        uploadedFile = null;
        fileInput.value = '';
        dropAreaContent.style.display = 'flex';
        fileInfoDiv.style.display = 'none';
        
        // Garante que os resultados de conversões antigas sejam limpos
        statusDiv.className = 'status';
        statusDiv.textContent = '';
        downloadContainer.style.display = 'none';
        progressContainer.style.display = 'none';

        // Re-exibe as opções corretas para o modo atual e esconde as outras
        videoOptions.style.display = (currentMode === 'video' ? 'flex' : 'none');
        audioOptions.style.display = (currentMode === 'audio' ? 'flex' : 'none');
    }


    convertButtons.forEach(button => {
        button.addEventListener('click', async () => {
            if (!uploadedFile || !socketId) {
                statusDiv.className = 'status error';
                statusDiv.textContent = 'Selecione um arquivo antes de converter.';
                return;
            }
            // Prepara UI para conversão
            statusDiv.textContent = ''; statusDiv.className = 'status';
            downloadContainer.style.display = 'none';
            progressContainer.style.display = 'block';
            progressBarFill.style.width = '0%';
            progressBarText.textContent = '0% - Iniciando...';
            convertButtons.forEach(btn => btn.disabled = true);

            const formData = new FormData();
            formData.append('media', uploadedFile);
            formData.append('mode', currentMode);
            const formatSelect = document.getElementById(`${currentMode}-format-select`);
            formData.append('format', formatSelect.value);
            formData.append('socketId', socketId);
            
            await fetch('/convert', { method: 'POST', body: formData });
        });
    });

    // --- Ouvintes de Eventos do Socket.IO ---
    socket.on('conversion_progress', (data) => {
        const percent = parseFloat(data.percent).toFixed(2);
        progressBarFill.style.width = `${percent}%`;
        progressBarText.textContent = `${percent}%`;
    });

    socket.on('conversion_success', (data) => {
        statusDiv.className = 'status success';
        statusDiv.textContent = 'Arquivo convertido com sucesso!';
        progressContainer.style.display = 'none';
        
        downloadContainer.style.display = 'flex';
        downloadFilename.textContent = data.convertedName;
        
        const downloadHandler = () => {
            const link = document.createElement('a');
            link.href = data.fileUrl;
            link.download = data.convertedName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        };
        
        const newDownloadButton = downloadButton.cloneNode(true);
        downloadButton.parentNode.replaceChild(newDownloadButton, downloadButton);
        document.getElementById('download-button').addEventListener('click', downloadHandler);

        // Habilita novamente os botões de conversão
        convertButtons.forEach(btn => btn.disabled = false);
    });

    socket.on('conversion_error', (data) => {
        progressContainer.style.display = 'none';
        statusDiv.className = 'status error';
        statusDiv.textContent = data.message;
        // Permite que o usuário tente novamente sem precisar selecionar o arquivo de novo
        convertButtons.forEach(btn => btn.disabled = false);
    });
});