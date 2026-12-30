import { useTheme } from '../app/theme';

export function Wordmark() {
  const [theme] = useTheme();
  return (
    <span className="skin-wordmark h-8">
      <img src={`/assets/wordmark-${theme}.png`} alt="STEMina" width={720} height={146} />
    </span>
  );
}
