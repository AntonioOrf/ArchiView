import { useEffect, useState } from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';
import { dimenticaMiniatura, generaMiniatura, miniaturaPronta, uriMiniatura } from '../miniature';

type Props = { uri: string; style?: StyleProp<ImageStyle>; resizeMode?: 'cover' | 'contain' | 'stretch' | 'center' };

export function Miniatura({ uri, style, resizeMode }: Props) {
  const [fatta, setFatta] = useState('');
  const [rotta, setRotta] = useState('');
  const pronta = rotta !== uri && (fatta === uri || miniaturaPronta(uri));
  useEffect(() => {
    if (miniaturaPronta(uri)) return;
    let attuale = true;
    generaMiniatura(uri)
      .then(() => { if (attuale) setFatta(uri); })
      .catch(e => console.warn('[miniature] generazione non riuscita', e));
    return () => { attuale = false; };
  }, [uri]);
  const onError = pronta ? () => { dimenticaMiniatura(uri); setRotta(uri); } : undefined;
  return <Image source={{ uri: pronta ? uriMiniatura(uri) : uri }} style={style} resizeMode={resizeMode} resizeMethod="resize" onError={onError} accessibilityIgnoresInvertColors />;
}
