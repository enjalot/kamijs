function bitsToBinaryString(value: number, digits: number): string {
  let result = '';
  let current = value;

  for (let index = 0; index < digits; index += 1) {
    result = `${Math.abs(current % 2)}${result}`;
    current >>>= 1;
  }

  return result;
}

function binaryStringToNumber(value: string): number {
  let result = 0;

  for (let index = 0; index < value.length; index += 1) {
    result *= 2;
    result += Number.parseInt(value[index]!, 10);
  }

  return result;
}

export function extractJavaLzw(input: Uint8Array): Uint8Array {
  if (input.length === 0) {
    return new Uint8Array();
  }

  const dictionary = new Map<number, string>();
  const codes: number[] = [];
  for (let index = 0; index < 256; index += 1) {
    dictionary.set(index, String.fromCharCode(index));
  }

  let padding = 0;
  let width = 0;
  for (const byte of input) {
    padding = width;
    width = byte;
  }

  if (width <= 0) {
    throw new Error('Invalid ORI LZW payload width.');
  }

  let cursor = 0;
  for (let index = 0; index < input.length - 1; index += width) {
    let packed = '';

    for (let inner = index; inner < index + width; inner += 1) {
      if (inner - padding + width < input.length * 8 - 8) {
        packed += bitsToBinaryString(input[cursor]!, 8);
        cursor += 1;
      }
    }

    for (let inner = 0; inner + width <= packed.length; inner += width) {
      codes.push(binaryStringToNumber(packed.slice(inner, inner + width)));
    }
  }

  const firstCode = codes.shift();
  if (firstCode === undefined) {
    return new Uint8Array();
  }

  let word = String.fromCharCode(firstCode);
  const output: number[] = [word.charCodeAt(0)];

  for (const code of codes) {
    let nextWord: string | undefined;
    if (dictionary.has(code)) {
      nextWord = dictionary.get(code);
    } else if (code === dictionary.size) {
      nextWord = word + word[0];
    }

    if (nextWord === undefined) {
      break;
    }

    for (let index = 0; index < nextWord.length; index += 1) {
      output.push(nextWord.charCodeAt(index));
    }

    dictionary.set(dictionary.size, word + nextWord[0]);
    word = nextWord;
  }

  return Uint8Array.from(output);
}