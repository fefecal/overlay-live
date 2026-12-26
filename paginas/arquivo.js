/* O endereço de uma imagem ou vídeo da pessoa. No app são /imagens/{nome} e /videos/{nome}; a demonstração guarda na memória. */
export const endereco = (c, tipo, nome) => !nome ? '' : c.estado.arquivos ? c.estado.arquivos[tipo + '/' + nome] || '' : `/${tipo}/${encodeURIComponent(nome)}`;
