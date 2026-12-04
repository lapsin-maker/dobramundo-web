# Créditos e licença do áudio

Todos os 25 arquivos de `public/audio/` (7 trilhas `musica_*.ogg` e 18 efeitos `sfx_*.ogg`) foram gerados pelo
próprio projeto, por síntese com numpy, sem samples de terceiros. São mono, 22050 Hz, em Ogg Vorbis. Seguem a licença
que a equipe definir para o Dobramundo.

- `musica_*.ogg`: laços de 16 compassos (vila, Amazônia e Caatinga, com 3 estágios cada). Cada bioma usa a mesma
  tonalidade e o mesmo andamento, para o fade cruzado.
- `sfx_*.ogg`: efeitos curtos de coleta, interface, fases e avisos do momento de foco.

## Compatibilidade

O motor (`src/audio/audio.ts`) detecta Ogg Vorbis com `canPlayType`. Se o navegador não tocar Ogg ou a decodificação
falhar, o jogo segue em silêncio, com um único aviso no console.

Pendente: converter os arquivos para M4A (AAC) como alternativa para navegadores sem Ogg. Fica para depois, pois esta
máquina não tem ffmpeg.
