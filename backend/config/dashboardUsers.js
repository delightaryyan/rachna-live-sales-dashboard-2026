const users = [
  {
    username: 'Rahul',
    salt: '23879906bea45ecde9558f828e3186a3',
    passwordHash: '3f0c67ef7589174d025bced82d733edd203629e0de904413756ddf77f3d9d9343d272f223af45743209c9b18739cbbd9511db8d4dd819a8926f4a1d13d99408e',
    role: 'salesperson',
    salespeople: ['Rahul', 'Mayank-Rahul']
  },
  {
    username: 'Rachna',
    salt: 'e67564d5998a1e6fdb055dce68dc3d64',
    passwordHash: 'a5203e9d7f4898c4861f2d8f849087b17af248b1fc89921c1635b998eb6c451d55a6e518ab9087afa1946d318b4b7732bd153a6655f833267c802668fcd6b8b9',
    role: 'salesperson',
    salespeople: ['Rachna', 'Mayank-Rachna']
  },
  {
    username: 'Pragati',
    salt: 'db79d0504ac56f533127d49d84c5f03e',
    passwordHash: '23447a0e960451da68c27a0bc349bc4480e6bf0c2fec1c342592a16cfdbb8a99bdcd2451f8ea4ee273e19c84df1fb8469a20cbd1be76b3eefa1e5a5c14c5031d',
    role: 'salesperson',
    salespeople: ['Pragati', 'Mayank-Pragati']
  },
  {
    username: 'Sohail',
    salt: '6693be3c4881c52a7b03b803ad6493ec',
    passwordHash: 'b55f7872e68e328162c2e7cdd934bb60feb9cefcb77d509436454ff4bcce8f03160ff4c7e6da10b5b9b97e2eb96d1ef76f01232cd879088b99f947ca8ca51789',
    role: 'salesperson',
    salespeople: ['Sohail', 'Mayank-Sohail']
  },
  {
    username: 'Admin',
    salt: '1331fc56fa28399785ebce2931c86b7a',
    passwordHash: 'a5267007a63a7d95eaec3484daffb2e963d9c54a4b0ade2ac94fe5dcb633d366e1059f1cc37ca83b5019b92e56175aaf1d9da81f7eecb3685f81f7e2fb088339',
    role: 'admin',
    salespeople: null
  }
];

module.exports = new Map(users.map((user) => [user.username.toLocaleLowerCase('en-IN'), user]));
