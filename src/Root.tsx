import React from "react";
import { Composition } from "remotion";
import { EpisodeScene, FRAMES } from "./Scene";
export const Root: React.FC = () => <Composition id="Episode" component={EpisodeScene} durationInFrames={FRAMES} fps={30} width={1080} height={1920} />;
