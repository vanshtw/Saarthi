import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { PROFILES, type Profile } from "@/lib/profiles";
import styles from "./styles.module.css";

interface Props {
  onPick: (profile: Profile) => void;
  onClose: () => void;
}

export default function ProfilePicker({ onPick, onClose }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    setTimeout(() => {
      window.addEventListener("mousedown", onClick);
      window.addEventListener("keydown", onKey);
    }, 0);
    return () => {
      window.removeEventListener("mousedown", onClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const shells = PROFILES.filter((p) => p.group === "shell");
  const agents = PROFILES.filter((p) => p.group === "agent");
  const tools = PROFILES.filter((p) => p.group === "tool");
  const parallel = PROFILES.filter((p) => p.group === "parallel");

  return (
    <motion.div
      ref={rootRef}
      className={styles.picker}
      initial={{ opacity: 0, x: -8, scale: 0.96 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: -8, scale: 0.96 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
    >
      <div className={styles.section}>
        <div className={styles.sectionLabel}>shells</div>
        {shells.map((p) => (
          <ProfileItem key={p.id} profile={p} onPick={onPick} />
        ))}
      </div>
      <div className={styles.divider} />
      <div className={styles.section}>
        <div className={styles.sectionLabel}>agents</div>
        {agents.map((p) => (
          <ProfileItem key={p.id} profile={p} onPick={onPick} />
        ))}
      </div>
      {tools.length > 0 && (
        <>
          <div className={styles.divider} />
          <div className={styles.section}>
            <div className={styles.sectionLabel}>tools</div>
            {tools.map((p) => (
              <ProfileItem key={p.id} profile={p} onPick={onPick} />
            ))}
          </div>
        </>
      )}
      {parallel.length > 0 && (
        <>
          <div className={styles.divider} />
          <div className={styles.section}>
            <div className={styles.sectionLabel}>parallel · isolated worktree</div>
            {parallel.map((p) => (
              <ProfileItem key={p.id} profile={p} onPick={onPick} />
            ))}
          </div>
        </>
      )}
    </motion.div>
  );
}

function ProfileItem({
  profile,
  onPick,
}: {
  profile: Profile;
  onPick: (p: Profile) => void;
}) {
  return (
    <button
      className={styles.item}
      onClick={() => onPick(profile)}
      style={{ ["--profile-accent" as string]: profile.color }}
      type="button"
    >
      <span className={styles.itemGlyph}>{profile.glyph}</span>
      <div className={styles.itemBody}>
        <div className={styles.itemLabel}>{profile.label}</div>
        <div className={styles.itemDesc}>{profile.description}</div>
      </div>
    </button>
  );
}
