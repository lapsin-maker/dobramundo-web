# Créditos e licença do áudio

Todos os 25 arquivos de `public/audio/` (7 trilhas `musica_*.ogg` e 18 efeitos `sfx_*.ogg`) foram gerados pelo
próprio projeto, por síntese com numpy, sem samples de terceiros. São mono, 22050 Hz, em Ogg Vorbis. Seguem a licença
que a equipe definir para o Dobramundo.

- `musica_*.ogg`: laços de 16 compassos (vila, Amazônia e Caatinga, com 3 estágios cada). Cada bioma usa a mesma
  tonalidade e o mesmo andamento, para o fade cruzado.
- `sfx_*.ogg`: efeitos curtos de coleta, interface, fases e avisos do momento de foco.

## Compatibilidade

O motor (`src/audio/audio.ts`) pede o OGG (Ogg Vorbis) sempre que o navegador o toca, conferido com `canPlayType`.
Quando não toca, como no Safari antigo do iPhone, iPad e Mac, pede a cópia em M4A (AAC) de mesmo nome. Se o navegador
não tocar nenhum dos dois, ou a decodificação falhar, o jogo segue em silêncio, com um único aviso no console.

As cópias M4A são geradas dos OGG por `tools/converter_audio_m4a.py` (precisa do ffmpeg no PATH ou em `FFMPEG`):
músicas a 48 kb/s e efeitos a 40 kb/s, sem metadados. Ficam fora do pré-cache do app instalado e são guardadas só
quando usadas, então quem toca OGG nunca as baixa. Ao trocar um OGG, rode o script de novo.

```bash
python -X utf8 tools/converter_audio_m4a.py
```
