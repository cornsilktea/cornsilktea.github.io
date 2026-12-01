const fs = require("fs");

class GlbTextureSwap {
  constructor(file) {
    const data = fs.readFileSync(file);
    const jsonLength = data.readUInt32LE(12);
    this.json = JSON.parse(data.toString("utf8", 20, 20 + jsonLength));
    this.binary = data.subarray(28 + jsonLength);
  }

  replaceFirstImage(png) {
    const target = this.json.images[0].bufferView;
    const chunks = [];
    let offset = 0;
    this.json.bufferViews.forEach((view, index) => {
      const bytes = index === target ? png : this.binary.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
      const padding = (4 - (bytes.length % 4)) % 4;
      view.byteOffset = offset;
      view.byteLength = bytes.length;
      chunks.push(bytes, Buffer.alloc(padding));
      offset += bytes.length + padding;
    });
    this.binary = Buffer.concat(chunks);
    this.json.buffers[0].byteLength = this.binary.length;
  }

  chunk(type, bytes, filler) {
    const padding = (4 - (bytes.length % 4)) % 4;
    const header = Buffer.alloc(8);
    header.writeUInt32LE(bytes.length + padding, 0);
    header.write(type, 4, "binary");
    return Buffer.concat([header, bytes, Buffer.alloc(padding, filler)]);
  }

  save(file) {
    const body = Buffer.concat([this.chunk("JSON", Buffer.from(JSON.stringify(this.json)), 0x20), this.chunk("BIN\0", this.binary, 0)]);
    const header = Buffer.alloc(12);
    header.write("glTF", 0);
    header.writeUInt32LE(2, 4);
    header.writeUInt32LE(12 + body.length, 8);
    fs.writeFileSync(file, Buffer.concat([header, body]));
  }
}

const [source, texture, destination] = process.argv.slice(2);
const swap = new GlbTextureSwap(source);
swap.replaceFirstImage(fs.readFileSync(texture));
swap.save(destination);
console.log("저장 " + destination);
