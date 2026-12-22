// Feed the original dimension tables to Blender without a browser or a second GLB export.
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
const result = await build({
  stdin: {
    contents: `
      export {room} from './rooms';
      export {large,furniture} from './furniture';
      export {small,prop} from './props';`,
    resolveDir: fileURLToPath(new URL("../src", import.meta.url)),
  },
  bundle: true,
  format: "esm",
  write: false,
});
const { room, large, furniture, small, prop } = await import(
  "data:text/javascript;base64," +
    Buffer.from(result.outputFiles[0].contents).toString("base64")
);
const output = {};
const ids =
  process.argv.length > 2
    ? process.argv.slice(2)
    : [...large.filter((id) => id !== "armchair"), ...small, "floor", "walls"];
for (const id of ids) {
  if (![...large, ...small, "floor", "walls"].includes(id)) throw Error(id);
  const make = large.includes(id)
    ? furniture
    : small.includes(id)
      ? prop
      : room;
  output[id] = {
    small: small.includes(id),
    lods: (make === room ? [false] : [false, true]).map((low) => {
      const commands = [];
      const kit = new Proxy(
        { low },
        {
          get(target, key) {
            return key === "low"
              ? low
              : (...args) => commands.push([key, ...args]);
          },
        },
      );
      make(kit, id);
      return commands;
    }),
  };
}
process.stdout.write(JSON.stringify(output));
