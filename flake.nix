{
    description = "Development shell for jsimgui";

    inputs = {
        nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
        flake-utils.url = "github:numtide/flake-utils";
    };

    outputs =
        { self, nixpkgs, flake-utils }:
        flake-utils.lib.eachDefaultSystem (system: let
            pkgs = import nixpkgs {
                inherit system;
            };

            python = pkgs.python3.withPackages (ps: [ps.ply]);
        in {
            devShells.default = pkgs.mkShell {
                packages = [
                    pkgs.nodejs_22
                    python
                    pkgs.emscripten
                ];

                shellHook = ''
                    export PATH="$PWD/node_modules/.bin:$PATH"
                '';
            };
        });
}
