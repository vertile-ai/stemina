import { useSiteSkin } from './Skins';

export function SteminaLogo({ className, onNavy = false }: { className: string; onNavy?: boolean }) {
  const skin = useSiteSkin();
  return (
    <span className={`skin-wordmark ${className}`}>
      <img src={onNavy || skin === 'dark' ? '/wordmark-dark.png' : '/logo.png'} alt="STEMina" width={720} height={146} />
    </span>
  );
}
