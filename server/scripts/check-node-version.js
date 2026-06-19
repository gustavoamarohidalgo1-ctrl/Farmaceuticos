const major = Number(process.versions.node.split(".")[0]);

if (major !== 22) {
  console.error(
    `Farmacia Vida requiere Node 22.x. Version actual: ${process.version}. Ejecuta "nvm use" antes de instalar.`
  );
  process.exit(1);
}
